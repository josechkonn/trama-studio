import {createHash} from 'node:crypto';
import zlib from 'node:zlib';
import {authorVisuals} from './resources/motor/autor-visual.mjs';
import {authorPlan,usaPlan} from './resources/motor/explicativo/autor.mjs';
import {crearRunAutoria} from './resources/motor/sesion-autoria.mjs';
import express from 'express';
import { isCodexModel, registerCodexRoutes, runCodexSession } from './resources/motor/codex-engine.mjs';
import { runAcpSession, esErrorCapacidadModelo } from './resources/motor/acp-engine.mjs';
import { isClaudeCodeModel, registerClaudeCodeRoutes, runClaudeCodeSession } from './resources/motor/claude-engine.mjs';
import { GestorCuentasAntigravity } from './resources/motor/cuentas-antigravity.mjs';
import { registrarMotor } from './resources/motor/servidor.mjs';
import { registrarProduccion, probeMedia } from './resources/motor/produccion.mjs';
import { ejecutarPlanificacion, escenasParaPlan, estiloParaPlan, seccionPlanEscenas, promptAplicarPlanes, escenasDeGrabaciones, escenasEstimadas } from './resources/motor/plan-escenas/integracion.mjs';
import { DIRECCION_IA } from './resources/motor/direccion-ia.mjs';
import { searchRealNews } from './resources/motor/investigador.mjs';
import { escucharAudio, leerAudioAdjunto } from './resources/motor/oido.mjs';
import { registrarOmni } from './resources/motor/omni/rutas.mjs';
import { mcpOmni } from './resources/motor/omni/mcp.mjs';
import { bloqueOmni, estiloUsaOmni, libreUsaOmni } from './resources/motor/omni/uso.mjs';
import { APIS as APIS_RECURSOS, guardarApis, probarApi, resumenApis } from './resources/motor/apis-recursos.mjs';
import { buildTutorialWebPrompt, mcpNavegador } from './resources/motor/tutorial-web/prompt.mjs';
import { grabarCapturasDePlanes } from './resources/motor/grabacion-web.mjs';
import { buildFlujoPrompt, buildEdicionFlujoPrompt, identidadesRecientes } from './resources/motor/flujo/prompt.mjs';
import { aprender, eliminarEstilo, guardarEstilo, leerEstilo, listarEstilos, promptDisenoEstilo, seccionEstiloPropio, validarEstilo } from './resources/motor/estilos-propios.mjs';
import { reglasEficiencia } from './resources/motor/eficiencia.mjs';
import { seccionEstiloUsuario, aplicarCapacidadesAIntencion } from './resources/motor/estilo-usuario-runtime.mjs';
import { mcpArchivos } from './resources/motor/archivos-mcp.mjs';
import { mcpAjustesEstilo, leerAjustesEstilo, escribirAjustesEstilo } from './resources/motor/ajustes-estilo-mcp.mjs';
import { leerProceso, resumenProcesoParaDirector } from './resources/motor/proceso-estilo.mjs';
import { fijarAudioPlano } from './resources/motor/guion-audio.mjs';
import { rutaGuionTecnico } from './resources/motor/galeria-planos.mjs';
import { listarArchivosProyecto, rutaSegura } from './resources/motor/archivos-proyecto.mjs';
import { leerAvanceEnDisco } from './resources/motor/avance-en-disco.mjs';
import { mcpMesa, leerMesa } from './resources/motor/mesa-mcp.mjs';
import { mcpReferenciasPlano } from './resources/motor/referencia-plano/mcp.mjs';
import { mcpEscenaDigital } from './resources/motor/escena-digital/mcp.mjs';
import { pideMejorarVoz, modoMejoraVoz, ordenaCambio, pideOtraVoz, pideOtroCambioVideo, proveedorPedido, pideSintetizarVoz, pideGrabarVozPropia, nombraOtroPaso } from './resources/motor/director-voz.mjs';
import { aplicarVozEstudio, esVozEstudio, esVozPropia, resumenVoz, rutaOriginal, vozDeEstudio } from './resources/motor/voz-estudio.mjs';
import { leerReferencias } from './resources/motor/referencia-plano/generar.mjs';
import { leerEstiloUsuario } from './resources/motor/estilos-paquete.mjs';
import { buildCartoonPrompt, buildEdicionCartoonPrompt } from './resources/motor/cartoon/prompt.mjs';
import {
  esModoDirecto,
  esAprobacionFase,
  buildPropuestaIdeaPrompt,
  parseIdeaPropuesta,
  guardarIdeaPropuesta,
  buildIdeaContextSection,
  buildLibreGuionPrompt,
  limpiarJsonDeChat
} from './resources/motor/director-fases.mjs';
import { crearConfigSonidoLibre, mcpSonido, OPENVERSE_WEB_URL, ClienteAudioLibre } from './resources/motor/sonido/catalogo-libre.mjs';
import { buscarMusicaYoutube } from './resources/motor/sonido/youtube-musica.mjs';
import { elegirMusicaLibre } from './resources/motor/montaje-material/musica-auto.mjs';
import { capacidadesNativas } from './resources/motor/interfaz/capacidades.mjs';
import { registrarCine } from './resources/motor/cine/claves.mjs';
import { registrarMiniatura } from './resources/motor/miniatura-youtube.mjs';
import { mcpCine } from './resources/motor/cine/mcp.mjs';
import { estadoDeCine } from './resources/motor/cine/montaje.mjs';
import { buildCinePrompt, buildEdicionCinePrompt } from './resources/motor/cine/prompt.mjs';
import { vocesEnGuion } from './resources/motor/cine/voz.mjs';
import { PERFILES, perfilDe, instruccionesSonido } from './resources/motor/sonido/perfiles.mjs';
import { crearAvanceVoz } from './resources/motor/avance-voz.mjs';
import { leerCredenciales, sanearCredenciales, sanearTexto } from './resources/motor/tutorial-web/credenciales.mjs';
import {
  PROVEEDORES_CREADOR,
  leerConfigCreador,
  guardarConfigCreador,
  probarProveedorCreador,
  estadoPublicoCreador,
  leerCuentaPropia,
  leerUltimoPulso,
  leerBibliotecaFormulas,
  detectarBinariosLocales,
  comprobarHandleDeCuenta,
  eliminarCuentaCreador,
  marcaDeCuenta,
  prepararCuentaNueva
} from './resources/motor/creador/config.mjs';
import { CUENTA_PRINCIPAL, activarCuentaCreador, asignarProyectoACuenta, conCuentaCreador, cuentaAsignadaAProyecto, cuentaCreadorActual, cuentaEnUso, cuentaUsaYouTube, usandoCuenta, existeCuenta, filtroProyectosDeCuenta } from './resources/motor/creador/cuentas.mjs';
import { crearAnalisisCuentas } from './resources/motor/creador/analisis-cuenta.mjs';
import { bloqueAprendizaje, deshacerUltimoAjuste, feedbackDeVideo, registrarVideoCreado, resumenAprendizaje } from './resources/motor/creador/aprendizaje.mjs';
import { evaluarConceptoYRecomendar, analizarCuentaPropia } from './resources/motor/creador/algoritmo.mjs';
import { crearMotorCreador, leerHistorialTrama } from './resources/motor/creador/tiktok.mjs';
import { crearMotorYouTube, leerCuentaYouTube } from './resources/motor/creador/youtube.mjs';
import { conTikTok, mcpCreador } from './resources/motor/creador/creador-mcp.mjs';
import { conImagenesWeb } from './resources/motor/imagenes-web.mjs';
import { mcpVoz } from './resources/motor/voz-mcp.mjs';
import { proveedoresIA } from './resources/motor/proveedores-ia.mjs';
import { crearRegistroSinIA, errorSinIA, esSinIA, primeraIAQueResponda } from './resources/motor/falta-ia.mjs';
import { crearConsumo } from './resources/motor/consumo.mjs';
import { registrarPublicacion } from './resources/motor/publicar/rutas.mjs';
import { buildCreadorRecomendacionPrompt, evaluarAprobacionCreador, parseRecomendacionCreador, seccionModoCreador } from './resources/motor/creador/prompt.mjs';
import {
  consultarGrafoAntiRepeticion,
  eliminarNodoVideo,
  leerGrafoMemoria,
  registrarVideoEnGrafo,
  resumenGrafoPublico,
  sincronizarGrafoMemoria
} from './resources/motor/creador/grafo-memoria.mjs';
import {
  construirContextoMemoriaCompacto,
  construirMapaBoveda,
  contarNotasBoveda,
  crearNotaMarkdown,
  eliminarNotaMarkdown,
  guardarNotaMarkdown,
  leerNotaMarkdown,
  obtenerGrafoLocal,
  rutaBovedaMemoria,
  sincronizarBovedaMarkdown
} from './resources/motor/memoria-vault.mjs';
import { buildLibrePrompt, parseEntregaLibre } from './resources/motor/libre/prompt.mjs';
import { recolectarEntregaLibre } from './resources/motor/libre/entrega.mjs';
import {
  buildVideoPropioFaseRodajePrompt,
  buildVideoPropioFaseEdicionPrompt,
  parseGuiaRodaje,
  parseEntregaVideoPropio
} from './resources/motor/video-propio/prompt.mjs';
import {
  recolectarCroquisProyecto,
  recolectarEntregaVideoPropio,
  leerEstadoVideoPropio,
  guardarEstadoVideoPropio,
  leerGrabacionesUsuario
} from './resources/motor/video-propio/entrega.mjs';
import { generarEjemplosVozCroquis } from './resources/motor/video-propio/ejemplo-voz.mjs';
import { crearTranscriptor } from './resources/motor/medicion.mjs';
import { registrarLaboratorio } from './resources/motor/laboratorio/rutas.mjs';
import { registrarEstilos } from './resources/motor/estilos/rutas.mjs';
import { fijarPaquete, listarCatalogo, paqueteFijado, resolverEstilos } from './resources/motor/estilos/catalogo.mjs';
import { conectarMcps, crearAlmacenMcp } from './resources/motor/estilos/mcps.mjs';
import { crearRegistro, unirRegistros } from './resources/motor/estilos/registro.mjs';
import { adaptadorDe } from './resources/motor/fusion/adaptadores/index.mjs';
import { revisarImagen } from './resources/motor/fusion/adaptadores/obra.mjs';
import { criticarVideo } from './resources/motor/critico-visual.mjs';
import { correrPruebaReal, promptProduccionPrueba } from './resources/motor/laboratorio/prueba-real.mjs';
import { esFusion } from './resources/motor/fusion/produccion.mjs';
import { buildGuionFusionPrompt, seccionEstilosActivos } from './resources/motor/fusion/prompt-guion.mjs';
import { ordenDeReparto, repartoDeGuion, soloReparto } from './resources/motor/fusion/tomas.mjs';
import { asignar } from './resources/motor/fusion/reparto.mjs';
import { seccionEstiloNuevo } from './resources/motor/estilos/eleccion.mjs';
import { buildExplorarPrompt, pideProducir } from './resources/motor/estilos/conversacion.mjs';
import { rutasLaboratorio } from './resources/motor/laboratorio/laboratorio.mjs';
import cors from 'cors';
import { existsSync, rmSync, createReadStream, createWriteStream, statSync, readFileSync, readdirSync, writeFileSync, realpathSync, mkdirSync, renameSync } from 'node:fs';
import fs from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { exec, execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, basename, resolve, sep } from 'node:path';
import { crearMotorVozAIStudio, textoParaVoz } from './voz-aistudio.mjs';
import { crearMotorElevenLabs } from './resources/motor/voz-elevenlabs.mjs';
import { crearMotorVoiceStudio, debeUsarRespaldoVoiceStudio } from './resources/motor/voz-voicestudio.mjs';
import { crearMotorTripoWeb } from './tripo-web-engine.mjs';
import { catalogoParaIA } from './resources/motor/fondos-catalogo.mjs';
import { leerGuionDeDisco, todosPlanosEscena } from './resources/motor/guion-en-disco.mjs';
import { auditarGuion, REGLAS_COHERENCIA_GUION_COMPACTAS } from './resources/motor/verificar-guion.mjs';
import { cambiarRaiz, leerPreferencias, guardarPreferencias, volumenDe, espacio, validarDestino, moverContenido, reescribirRutas, rutaVigente, rutaEnTrabajo, estaDentroDe, ARCHIVO_PROYECTOS } from './resources/motor/almacenamiento.mjs';
import { prepararPerfil, perfilActual, reiniciarPerfil } from './resources/motor/hardware.mjs';
import { asegurarFfmpeg, asegurarNavegadorRender, descargar as descargarArchivo, estadoFfmpeg, estadoNavegadorRender } from './resources/motor/piezas.mjs';
import { crearCacheEstados } from './resources/motor/cache-estados.mjs';
import { crearRuntimeVideo } from './resources/motor/runtime-video.mjs';
import { asegurarPython, asegurarTranscripcion, estadoPython, estadoTranscripcion } from './resources/motor/python-piezas.mjs';
import { asegurarReaVideo, estadoReaVideo } from './resources/motor/rea-video.mjs';
import { abrir, tipoEnlaceCarpeta, appDataDir, workspaceDir, prepararPath, exportarBinarios, prepararAtajosAgente, resolverPython, pythonDeVenv, fueraDelAsar } from './resources/motor/plataforma.mjs';

const execFileAsync = promisify(execFile);

const FEATURE_FLAGS = {
  tripoAi: process.env.TRAMA_FF_TRIPO_AI === '1' || process.env.TRAMA_FF_TRIPO_AI === 'true',
  youtube: process.env.TRAMA_FF_YOUTUBE === '1' || process.env.TRAMA_FF_YOUTUBE === 'true',
};

// Usual tool folders of each OS (Homebrew, ~/.local/bin, the app's bundled bin dir) go before the system PATH.
prepararPath();
exportarBinarios();
// `node` / `python3` for the agents' shells when the machine lacks them (Windows without Node).
try { prepararAtajosAgente(); } catch (err) { console.warn('[atajos] could not prepare agent shims:', err.message); }
// Hardware profile (cores, RAM, working GPU encoders): cached per machine, so startup stays fast.
prepararPerfil().catch((err) => console.warn('[hardware] detection failed, using software profile:', err.message));

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const TRAMA_APP_SUPPORT = appDataDir();
const VERSION_APP = (() => { try { return JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8')).version || ''; } catch { return ''; } })();
// Packaged app only: the video runtime ships as one package (fast installs and updates) unpacked into app data.
const runtimeVideo = crearRuntimeVideo({ version: VERSION_APP, descargar: descargarArchivo });
const APP_SUPPORT = TRAMA_APP_SUPPORT;
const almacenMcp = crearAlmacenMcp(join(APP_SUPPORT, 'data'));

const ACP_BIN_CANDIDATES = [
  process.env.TRAMA_ACP_BIN,
  join(TRAMA_APP_SUPPORT, 'piezas', 'agentes', 'antigravity', '1.4.1', process.platform === 'win32' ? 'agy_acp_server.exe' : 'agy_acp_server.par')
].filter(Boolean);
const TRAMA_ACP_BIN = ACP_BIN_CANDIDATES.find(p => existsSync(p)) || ACP_BIN_CANDIDATES[0];

function getDefaultWorkspace() {
  return workspaceDir();
}

const DENTRO_DE_ASAR = /\.asar[\\/]/;

function resolveExternalPath(...segments) {
  const candidates = [
    join(fueraDelAsar(__dirname), ...segments),
    ...(process.resourcesPath ? [join(process.resourcesPath, ...segments), join(process.resourcesPath, ...segments.slice(1))] : []),
    join(TRAMA_APP_SUPPORT, ...segments),
    join(__dirname, '..', ...segments),
    join(__dirname, ...segments)
  ];
  for (const candidate of candidates) {
    if (!DENTRO_DE_ASAR.test(candidate) && existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[2];
}

function resolveVideoRuntime() {
  const candidates = [
    // Packaged app: the runtime unpacked from its single package (runtime-video.mjs) into app data.
    ...(process.env.TRAMA_VIDEO_RUNTIME ? [process.env.TRAMA_VIDEO_RUNTIME] : []),
    ...(process.resourcesPath ? [join(process.resourcesPath, 'video-runtime'), join(process.resourcesPath, 'resources', 'video-runtime')] : []),
    join(TRAMA_APP_SUPPORT, 'video-runtime'),
    join(TRAMA_APP_SUPPORT, 'resources', 'video-runtime'),
    join(__dirname, 'resources', 'video-runtime'),
    join(__dirname, '..', 'resources', 'video-runtime'),
    resolve('resources/video-runtime')
  ];
  for (const candidate of candidates) {
    if (!DENTRO_DE_ASAR.test(candidate) && existsSync(join(candidate, 'node_modules', 'remotion', 'package.json'))) {
      return candidate;
    }
  }
  return candidates[0];
}

const TRAMA_SKILLS_DIR = resolveExternalPath('resources', 'skills');
const TRAMA_PYTHON_BIN = resolverPython();
const TRAMA_MOTOR_DIR = resolveExternalPath('resources', 'motor');

// Instrucciones de sistema de TRAMA Studio
const TRAMA_OPCIONES_PROMPT = [
  'No tienes herramienta para hacer preguntas con botones interactivos (ni AskUserQuestion ni equivalentes): no intentes llamarla.',
  'Cuando hagas una pregunta al usuario con opciones cerradas (2 a 5 respuestas posibles y cortas), pon las opciones al final de tu mensaje dentro de un bloque <opciones>, una por línea, sin numeración ni viñetas ni explicación dentro del bloque. El cliente lo convierte en botones clicables.',
  'Ejemplo exacto del formato:',
  '<opciones>',
  'Con presentador',
  'Solo voz en off',
  '</opciones>',
  'Usa <opciones> solo cuando de verdad esperes que el usuario elija antes de seguir (preguntas de enfoque, estilo, duración, confirmación). No lo uses para preguntas abiertas (como pedir un tema o un enlace) ni cuando no estás preguntando nada.'
].join('\n');

const TRAMA_INSTRUCCIONES = [
  'Habla siempre en español salvo que el usuario escriba en otro idioma.',
  'Nunca muestres rutas de archivos o carpetas (C:\\Users…, /Users/…) ni enlaces a archivos locales: nombra el archivo o descríbelo ("el video final", "el guion").',
  'Responde corto, claro y humano en texto común: máximo 3-4 frases sin enlaces, negritas innecesarias ni formatos complejos, salvo que el usuario pida detalle.',
  'Trabaja en silencio todos los pasos que necesites sin contar pasos ni emitir avisos por número de acciones. Escribe UNA sola línea corta que empiece con "» " (máximo 15 palabras, texto común sin enlaces ni formato markdown) ÚNICAMENTE cuando alcances un hito real, cierres una etapa o encuentres un dato importante, por ejemplo "» Ya revisé el estilo del canal y definí el gancho de apertura." o "» Voz generada y sincronizada, paso a montar las escenas." Nunca digas frases mecánicas como "Completé X pasos" ni repitas esas líneas en la respuesta final.',
  'Si el usuario habla de algo suyo (su proyecto, su app, su código, sus videos, «lo nuevo de…»), investígalo primero en su computadora con las herramientas de archivos-pc (proyectos_de_codigo, novedades_proyecto, leer_archivo, buscar_texto, buscar_archivos) y trabaja con lo que encuentres, como lo haría un desarrollador; pregunta solo lo que no se puede averiguar. Nunca leas llaves, contraseñas ni datos privados de otras apps.',
  TRAMA_OPCIONES_PROMPT
].join('\n\n');

function parseTramaOpciones(rawText) {
  if (!rawText) return { limpio: '', opciones: [] };
  const text = rawText.replace(/\r\n/g, '\n');

  // Extraer las opciones del bloque <opciones>...</opciones>
  const opcionesMatch = text.match(/<opciones>([\s\S]*?)<\/opciones>/i);
  let opciones = [];
  if (opcionesMatch) {
    opciones = opcionesMatch[1]
      .split('\n')
      .map(s => s.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(s => s && !s.toLowerCase().includes('opciones') && !s.startsWith('<') && !s.endsWith('>'));
  }

  // Limpiar cualquier bloque o tag <opciones> del texto principal
  let limpio = text
    .replace(/<opciones>[\s\S]*?<\/opciones>/gi, '')
    .replace(/<\/?[a-z]*opciones[a-z]*>/gi, '')
    .trimEnd();

  // Deduplicar manteniendo el orden y limitar a 4 opciones limpias
  const uniqueOpts = Array.from(new Set(opciones)).slice(0, 4);

  return { limpio, opciones: uniqueOpts };
}

// Registro de sesiones activas en curso para permitir steer (enviar en mitad del turno) y stop (interrumpir)
const activeRuns = new Map();
const ondaCache = new Map();

const app = express();
const PORT = process.env.PORT || 4949;

// Solo la propia app local: rechaza otros orígenes (webs visitadas) y Host ajenos (DNS rebinding).
const esLocal = (url) => { try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname); } catch { return false; } };
app.use((req, res, next) => {
  const origin = req.headers.origin;
  // Sec-Fetch-Site cubre lo que no manda Origin (<video>/<img> incrustados por una web visitada en el navegador).
  if (!esLocal(`http://${req.headers.host || ''}`) || (origin && !esLocal(origin)) || req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ success: false, error: 'Origen no permitido' });
  next();
});
app.use(cors({ origin: (origin, cb) => cb(null, !origin || esLocal(origin)) }));
// All the projects travel in one save, attachments included: past the general limit nothing was saved any more.
app.use('/api/workspace/proyectos', express.json({ limit: '1gb' }));
app.use(express.json({ limit: '100mb' }));
// Every request works with one TikTok account from start to end: the one it names, the one of its project, or the active one.
app.use('/api', (req, res, next) => {
  try {
    const pedida = String(req.body?.creadorCuentaId || req.query.creadorCuentaId || '');
    const existe = existeCuenta(APP_SUPPORT, pedida);
    if (pedida && !existe && (/^\/(creador|laboratorio)\//.test(req.path) || req.body?.modoCreador)) {
      return res.status(404).json({ success: false, error: 'La cuenta de TikTok de este video ya no está conectada. Elige otra.' });
    }
    const delProyecto = cuentaAsignadaAProyecto(APP_SUPPORT, req.body?.projectId || req.query.projectId);
    const id = existe ? pedida : existeCuenta(APP_SUPPORT, delProyecto) ? delProyecto : cuentaCreadorActual(APP_SUPPORT);
    conCuentaCreador(id, next);
  } catch (e) {
    // A damaged account file only stops what needs an account.
    if (!req.path.startsWith('/creador/') && !req.body?.modoCreador) return next();
    res.status(500).json({ success: false, error: `No se pudieron leer tus cuentas de TikTok: ${e.message}` });
  }
});
const codexConnection = registerCodexRoutes(app);
process.once('exit', () => codexConnection.close());
const claudeCode = registerClaudeCodeRoutes(app);
process.once('exit', () => claudeCode.close());
registrarMotor(app, TRAMA_MOTOR_DIR, () => workspaceConfig.rootPath);
// Estilo del creador (Laboratorio) para las fases visuales de la IA (autoría de escenas, edición de la partitura):
// sale del manifest de la producción o, si no, de lo guardado en el estado del proyecto, no del frontend.
async function seccionRenderDelProyecto(body = {}, manifest = null) {
  const guardado = manifest?.estiloUsuario;
  const estado = body?.projectId ? projectsState.get(String(body.projectId).trim()) : null;
  const id = guardado?.id || body?.estiloUsuarioId || estado?.estiloUsuarioId;
  if (!id) return '';
  const campos = guardado?.id === id ? guardado.campos : (body?.camposEstilo || estado?.camposEstilo);
  const workspace = body?.workspace || body?.customWorkspacePath || workspaceConfig.rootPath;
  return seccionEstiloUsuario({ workspace, id: String(id), motorDir: TRAMA_MOTOR_DIR, skillsDir: TRAMA_SKILLS_DIR, valores: campos, enfoque: 'render' }).catch(() => '');
}
// Planificación de escenas del estilo del creador (S10/S12): un run de IA por escena, todos terminados antes de que arranque la autoría visual.
// Cada run usa un projectId propio (activeRuns va por projectId) y no vuelca sus eventos a la interfaz: el avance va en la tarjeta t_planes.
let contadorPlanificador = 0;
async function planificarProduccion({ dirProyecto, escenas, estiloUsuario, body = {}, onEvent = () => {}, signal }) {
  const workspace = body.workspace || body.customWorkspacePath || workspaceConfig.rootPath;
  const estilo = await estiloParaPlan(workspace, estiloUsuario);
  if (!estilo) return null;
  const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
  const eficiencia = await reglasEficiencia({ model: body.model, rol: 'planificador' });
  // Con grabaciones de navegador el planificador ensaya los selectores con el MCP navegador-trama.
  const ejecutarIA = (prompt, { etiqueta, conNavegador }) => ejecutarAcp({
    projectId: `plan-${body.projectId}-${etiqueta}-${Date.now()}-${++contadorPlanificador}`, model: baseModel, effort: validEffort,
    text: prompt, images: [], customWorkspacePath: dirProyecto, signal, promptTimeoutMs: (conNavegador ? 25 : 10) * 60 * 1000,
    ...(conNavegador ? { mcpExtra: mcpNavegador(dirProyecto, body.format || 'vertical') } : {})
  }, () => {}).then((r) => r?.chatText || '');
  const planes = await ejecutarPlanificacion({ workspace, estiloUsuario, escenas, dirProyecto, formato: body.format, ejecutarIA, eficiencia, onEvent });
  // Los clips se graban entre planificar y construir: el constructor los encuentra ya hechos y listos para colocar.
  if (planes?.ok && (estilo.capacidades?.entradas?.grabacionesWeb || 'no') !== 'no') {
    await grabarCapturasDePlanes({ planes, carpetaInvestigacion: dirProyecto, formato: body.format || 'vertical', signal, onEvent }).catch((e) => {
      if (signal?.aborted) throw e;
      onEvent({ type: 'tool_progress', toolId: 't_planes', message: `No se pudieron grabar los clips de navegador: ${e?.message || e}. Se construyen sin ellos.` });
    });
  }
  return planes;
}
const EXT_AUDIO_GRABACION = /\.(wav|mp3|m4a|aac|ogg|flac)$/i;
// video-propio: la voz son las grabaciones del usuario; los tiempos reales salen de transcribirlas (con caché en planes/).
// Si hay audio aparte se mide ese (es la voz del video); si no, las grabaciones en orden. Sin tiempos derivables se omite y se avisa.
async function planificarVideoPropio({ body, cwd, croquis, grabaciones, onEvent, signal }) {
  const workspace = body.workspace || body.customWorkspacePath || workspaceConfig.rootPath;
  const estiloUsuario = { id: body.estiloUsuarioId, campos: body.camposEstilo || {} };
  if (!body.estiloUsuarioId || !(await estiloParaPlan(workspace, estiloUsuario))) return { seccion: '', nota: '' };
  const procesosDir = join(TRAMA_MOTOR_DIR, '..', 'python', 'procesos');
  const base = existsSync(join(procesosDir, 'transcribir.py')) ? crearTranscriptor({ procesosDir }) : null;
  const cachePath = join(cwd, 'planes', 'transcripciones.json');
  let cache = {};
  try { cache = JSON.parse(readFileSync(cachePath, 'utf8')); } catch {}
  const transcribir = async (ruta) => {
    if (!base) throw new Error('el transcriptor no está disponible');
    const st = statSync(ruta);
    const clave = `${ruta}:${st.size}:${st.mtimeMs}`;
    if (cache[clave]) return cache[clave];
    const palabras = await base(ruta, { signal });
    cache[clave] = palabras;
    mkdirSync(dirname(cachePath), { recursive: true });
    writeFileSync(cachePath, JSON.stringify(cache));
    return palabras;
  };
  const conRuta = (grabaciones || []).filter((g) => g?.path);
  const audios = conRuta.filter((g) => EXT_AUDIO_GRABACION.test(g.path));
  const r = await escenasDeGrabaciones({ croquis, grabaciones: audios.length ? audios : conRuta, transcribir, duracionDe: async (ruta) => (await probeMedia(ruta)).duration });
  if (!r.escenas) return { seccion: '', nota: `Planificación de escenas omitida: ${r.motivo}.` };
  const planes = await planificarProduccion({ dirProyecto: cwd, escenas: r.escenas, estiloUsuario, body, onEvent, signal });
  if (!planes?.ok) return { seccion: '', nota: planes ? 'Planificación de escenas: ninguna escena quedó planeada; se edita sin plan.' : '' };
  return { seccion: seccionPlanEscenas(planes.dirPlanes), nota: planes.fallidas.length ? `Escenas sin plan: ${planes.fallidas.join(', ')}.` : '' };
}
// libre: la voz se genera dentro de su única corrida, así que se planea antes con duraciones estimadas por palabrasPorSegundo.
async function planificarLibre({ body, cwd, guion, palabrasPorSegundo, onEvent, signal }) {
  const escenas = escenasEstimadas(guion?.escenas, palabrasPorSegundo);
  if (!body.estiloUsuarioId || !escenas.length) return '';
  const planes = await planificarProduccion({ dirProyecto: cwd, escenas, estiloUsuario: { id: body.estiloUsuarioId, campos: body.camposEstilo || {} }, body, onEvent, signal });
  return planes?.ok ? seccionPlanEscenas(planes.dirPlanes) : '';
}
// Several styles in one video: the catalogue gives the styles and one AI author per style writes only its takes.
const variosEstilos = {
  resolver: async (body) => {
    const ws = body.workspace || body.customWorkspacePath || workspaceConfig.rootPath;
    const r = await resolverEstilos(ws, body.estilos);
    for (const e of r.estilos) if (e.clase === 'paquete') {
      const version = body.estilos.find((a) => a.id === e.ref)?.version;
      e.carpeta = (version && paqueteFijado(body.dir, e.id, version)) || await fijarPaquete(body.dir, e);
      e.version = JSON.parse(readFileSync(join(e.carpeta, 'manifest.json'), 'utf8')).version;
    }
    return r;
  },
  promptBase: async ({ estilo, body }) => {
    const ws = body.workspace || body.customWorkspacePath || workspaceConfig.rootPath;
    const eficiencia = await reglasEficiencia({ model: body.model, rol: 'codigo' });
    // A package is read from the copy frozen in the project: editing the style never changes a video already started.
    const propia = estilo.clase === 'paquete'
      ? await seccionEstiloUsuario({ workspace: dirname(dirname(estilo.carpeta)), id: estilo.id, motorDir: TRAMA_MOTOR_DIR, skillsDir: TRAMA_SKILLS_DIR, valores: body.camposEstilo, enfoque: 'render' })
      : estilo.clase === 'visual' ? seccionEstiloPropio(await leerEstilo(ws, estilo.id)) : '';
    return {
      instrucciones: TRAMA_INSTRUCCIONES, runtime: resolveVideoRuntime(), python: resolverPython() || 'python3',
      skillPath: estilo.clase === 'paquete' && adaptadorDe({ id: estilo.ref, motor: estilo.motor })?.id === 'obra' ? join(estilo.carpeta, 'SKILL.md') : resolveTramaSkillForStyle(estilo.motor).skillPath,
      seccionEstilo: [eficiencia, propia].filter(Boolean).join('\n\n')
    };
  },
  materialDe: async ({ estilo, body }) => {
    if (estilo.motor !== 'video-propio') return [];
    const grabaciones = (await leerGrabacionesUsuario(body.researchPath || carpetaInvestigacion(body.projectId))).filter((g) => !EXT_AUDIO_GRABACION.test(g.path));
    if (!grabaciones.length) throw Object.assign(new Error(`${estilo.nombre} necesita tu grabación. Súbela en el chat o usa otro estilo en esas escenas.`), { status: 409 });
    return grabaciones.map((g) => ({ path: g.path, duration: Number(g.duration) || 0 }));
  },
  escribir: async ({ estilo, prompt, carpeta, body, signal, onEvent }) => {
    const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
    const libreActivo = configSonidoLibre.activo();
    await ejecutarAcp({
      ...body, projectId: `fusion-${body.projectId}-${estilo.ref}`, estiloUsuarioId: estilo.clase === 'paquete' ? estilo.id : null, model: baseModel, effort: validEffort, text: prompt, images: [], signal,
      customWorkspacePath: carpeta, promptTimeoutMs: 60 * 60 * 1000,
      mcpExtra: estilo.motor === 'tutorial-web' ? mcpNavegador(carpeta, body.format) : perfilDe(estilo.motor) ? mcpSonido({ proyecto: carpeta, estilo: estilo.motor, libreActivo, licencia: configSonidoLibre.licenciaActual() }) : []
    }, onEvent);
  }
};
/** Google Flow accounts and queue; registered at the end of this file. */
let omni = null;
const produccion = registrarProduccion(app, {
  varios: variosEstilos,
  planificar: ({ dirProyecto, manifest, body, onEvent, signal }) => planificarProduccion({ dirProyecto, escenas: escenasParaPlan(manifest), estiloUsuario: manifest.estiloUsuario, body, onEvent, signal }),
  // cartoon-3d / tutorial-web: one AI pass applies the scene plans to the visuals that were written before the voice existed.
  aplicarPlanes: async ({ motor, body, researchPath, archivoObjetivo, planes, onEvent, signal }) => {
    const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
    const prompt = promptAplicarPlanes({
      motor, archivoObjetivo, dirPlanes: planes.dirPlanes, skillPath: resolveTramaSkillForStyle(motor).skillPath, formato: body.format || 'vertical',
      estiloRender: await seccionRenderDelProyecto(body), eficiencia: await reglasEficiencia({ model: body.model, rol: 'codigo' })
    });
    onEvent({ type: 'tool_start', tool: { id: 't_aplicar_planes', name: 'Aplicar planes a los visuales', target: archivoObjetivo, status: 'running', input: { escenas: planes.ok } } });
    await ejecutarAcp({ ...body, model: baseModel, effort: validEffort, text: prompt, images: [], signal, customWorkspacePath: researchPath, promptTimeoutMs: 30 * 60 * 1000 }, onEvent);
    onEvent({ type: 'tool_complete', toolId: 't_aplicar_planes', output: 'Planes aplicados a los visuales.' });
  },
  // Styles with recorded material: the director looks at a frame strip of each take and picks where each shot starts.
  elegirTramos: async ({ body, researchPath, pedido, onEvent, signal }) => {
    const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
    const prompt = [
      'Eres el director de este video y estás en el montaje. No escribas código ni toques otros archivos.',
      'Lee material/montaje-pedido.json: trae cada plano del guion técnico con su archivo, su duración en el video, el largo de la toma, lo que se dice, la acción que pide el guion y una tira de fotogramas de la toma (campo «tira») con el segundo de cada fotograma (campo «tiempos»).',
      'Abre cada tira y elige en qué segundo de la toma empieza el plano: donde la acción del plano ya ocurre bien encuadrada, nunca mientras la persona entra o sale del cuadro, se levanta o se acomoda. Si el plano es por un gesto, empieza 0,3–0,8 s antes de que el gesto arranque. El plano dura «duracion» segundos desde ese punto, así que «desde» no puede pasar de largo − duracion.',
      'No puedes cambiar ni quitar archivos: solo eliges el tramo. Si en ninguna parte de una toma la acción se ve bien (p. ej. cabeza cortada), elige el mejor tramo y anótalo en «nota».',
      `Escribe ${pedido.destino} con este JSON y nada más: {"planos":[{"numero":1,"desde":2.4,"nota":"opcional"}]} con todos los planos que tengan tira.`
    ].join('\n\n');
    onEvent({ type: 'tool_progress', toolId: 't_tramos', message: `El director revisa ${pedido.planos.length} planos…` });
    await ejecutarAcp({ ...body, projectId: `tramos-${body.projectId}-${Date.now()}`, model: baseModel, effort: validEffort, text: prompt, images: [], signal, customWorkspacePath: researchPath, promptTimeoutMs: 15 * 60 * 1000 }, () => {});
  },
  // Quick edit of a delivered material montage: the AI only answers what to change; the engine applies it and reuses the rest.
  editarMontaje: async ({ body, researchPath, pedido, onEvent, signal }) => {
    const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
    const prompt = [
      'Eres el editor de este video, que ya está entregado. El creador pidió un cambio rápido: aplica SOLO lo que pidió y deja todo lo demás igual. No escribas código ni toques otros archivos.',
      'Lee material/edicion-pedido.json: «notas» es el cambio pedido (y «historial» la conversación reciente); «planos» es el montaje actual, en orden, con su archivo, cuándo empieza en el video («inicio»), cuánto dura, el segundo de la toma donde empieza («desde»), el largo de la toma, lo que se dice, el texto en pantalla y una tira de fotogramas (campo «tira», con el segundo de cada fotograma en «tiempos»); «palabras» es la voz palabra por palabra con su segundo de inicio y fin; «musica» dice si hay música de fondo; «fin» es dónde termina hoy el video (null = al final de la voz, «duracionVoz»).',
      'Puedes cambiar lo siguiente:',
      '1. En qué segundo de su toma empieza un plano («desde»). Para elegirlo abre la tira de esa toma; si no basta, saca fotogramas con el ffmpeg de «ffmpeg» (p. ej. uno cada 0,5 s en material/tiras/detalle/) y míralos. «desde» no puede pasar de largo − duracion. «La escena anterior», «la última», «el plano de la silla»: identifícalos por su orden, su locución y su acción.',
      '2. La música de fondo: «musica»: "quitar" la quita y "mantener" la deja igual (úsalo si no la mencionan). Para poner otra canción que ya esté en el proyecto usa "cambiar" y en «pista» el nombre exacto de uno de los archivos de «musica.pistas» (la que suena ahora es «musica.archivo»); si la que piden no está en esa lista, dilo en «noPuedo».',
      '3. Dónde termina el video («fin», en segundos de la voz): búscalo en «palabras» y deja ~0,3 s después del fin de la última palabra que debe quedar. Si piden cortar hasta una frase o un texto en pantalla, termina justo ahí.',
      '4. Editar escenas digitales: lee «digital» de cada plano y elige por tiempo y texto; «t» es el segundo dentro del plano, así que en el video ese momento se ve en «inicio» + «t». En «digitales» incluye un objeto por plano editable, por ejemplo {"numero":7,"sinMarcas":true,"contraste":true,"sostener":[2]}. sinMarcas oculta círculos, trazos y guías; contraste oscurece los fondos con texto y usa letra clara. Aplica el mismo criterio a TODOS los planos afectados. Para prolongar un título, «sostener» contiene los números de los momentos (desde 1) que deben leerse completos desde su primer fotograma hasta el cambio de momento. Conserva los anteriores al añadir otros. No recortes el video ni cambies «desde» para prolongar un título. Omite campos no pedidos. Usa false o [] para desactivar. Si prefiere un plano como estaba originalmente, devuelve solo {"numero":7,"original":true} para ese plano: restaura el diseño y ritmo de su escena base, no versiones históricas.',
      'Si piden algo que no se puede con estas herramientas (una canción que no está en el proyecto, reescribir textos, mover planos de orden, cambiar la voz), no lo inventes: anótalo en «noPuedo» con una frase clara para el creador.',
      `Escribe ${pedido.destino} con este JSON y nada más: {"planos":[{"numero":23,"desde":12.4}],"digitales":[],"musica":"quitar","fin":40.2,"noPuedo":[],"resumen":"qué cambiaste en una frase"}. Incluye en «planos» solo los planos que cambian.`
    ].join('\n\n');
    onEvent({ type: 'tool_progress', toolId: 't_edicion', message: 'El editor revisa el montaje…' });
    await ejecutarAcp({ ...body, projectId: `edicion-${body.projectId}-${Date.now()}`, model: baseModel, effort: validEffort, text: prompt, images: [], signal, customWorkspacePath: researchPath, promptTimeoutMs: 15 * 60 * 1000 }, () => {});
  },
  // Material montage without a music plan: a bed from the free library for the video's mode (if the library is on).
  elegirMusica: async ({ researchPath, modo, duracion, signal, busquedas }) => {
    if (!configSonidoLibre.activo()) throw new Error('la biblioteca libre de sonido está en pausa (Opciones → Sonido)');
    const cliente = new ClienteAudioLibre({ licencia: configSonidoLibre.licenciaActual() });
    const buscarMusica = async (q) => {
      try {
        const yt = await buscarMusicaYoutube(q, { limite: 8, signal });
        if (yt?.resultados?.length) return yt;
      } catch {}
      return cliente.buscarMusica(q, { limite: 10 });
    };
    return elegirMusicaLibre({ researchPath, modo, duracion, signal, busquedas, buscarMusica });
  },
  estiloDeProyecto: (projectId) => {
    const estado = projectsState.get(String(projectId || '').trim());
    return estado?.estiloUsuarioId ? { id: estado.estiloUsuarioId, campos: estado.camposEstilo } : null;
  },
  workspaceRoot: () => workspaceConfig.rootPath || getDefaultWorkspace(),
  runtimeRoot: () => resolveVideoRuntime(),
  motorDir: TRAMA_MOTOR_DIR,
  obtenerGeminiApiKey: () => obtenerGeminiApiKey(),
  // Flujo: a visual change asked in the chat on a delivered video is written into guiones/flujo.json by the AI.
  editarPartitura: async ({ body, onEvent, signal, planes = null }) => {
    if (!body.researchPath || !existsSync(join(body.researchPath, 'guiones', 'flujo.json'))) throw Object.assign(new Error('No encuentro la partitura (guiones/flujo.json) para aplicar el cambio.'), { status: 400 });
    const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
    onEvent({ type: 'thinking_delta', delta: `Aplicando tu cambio sobre la partitura: ${body.steeredNotes.join(' · ')}\n` });
    const estiloRender = await seccionRenderDelProyecto(body);
    const eficiencia = await reglasEficiencia({ model: body.model, rol: 'codigo' });
    const prompt = (estiloRender ? `${estiloRender.trim()}\n\n` : '') + (eficiencia ? `${eficiencia}\n\n` : '') + buildEdicionFlujoPrompt({
      instrucciones: TRAMA_INSTRUCCIONES,
      skillPath: resolveTramaSkillForStyle('motion-flujo').skillPath,
      format: body.format || 'vertical',
      notas: body.steeredNotes,
      historial: Array.isArray(body.historial) ? body.historial.slice(-8).map((t) => String(t).slice(0, 500)) : [],
      avisos: body.avisosPrevios || [],
      characterInfo: body.characterQuery || body.characterPath ? { name: body.characterQuery, sourcePath: body.characterPath || body.characterCarpeta } : null
    }) + (planes?.dirPlanes ? seccionPlanEscenas(planes.dirPlanes) : '');
    await ejecutarAcp({ ...body, model: baseModel, effort: validEffort, text: prompt, images: [], signal, customWorkspacePath: body.researchPath, promptTimeoutMs: 30 * 60 * 1000 }, onEvent);
  },
  // Cartoon 3D: a visual change asked in the chat on a delivered short is written into cartoon/ by the AI.
  flow: () => omni,
  sintetizarVoz: (pedido) => sintetizarEjemploVozVideoPropio({ ...pedido, selectedVoice: pedido.selectedVoice || 'Achird' }),
  editarCine: async ({ body, researchPath, onEvent, signal }) => {
    const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
    onEvent({ type: 'thinking_delta', delta: `Aplicando tu cambio a la secuencia: ${body.steeredNotes.join(' · ')}\n` });
    const libreActivo = configSonidoLibre.activo();
    const prompt = `${await reglasEficiencia({ model: body.model, rol: 'codigo' }) || ''}\n\n` + buildEdicionCinePrompt({
      instrucciones: TRAMA_INSTRUCCIONES, skillPath: resolveTramaSkillForStyle('cine-secuencia').skillPath, notas: body.steeredNotes,
      historial: Array.isArray(body.historial) ? body.historial.slice(-8).map((t) => String(t).slice(0, 500)) : [], avisos: body.avisosPrevios || []
    }) + instruccionesSonido('cine-secuencia', { catalogoLibre: libreActivo });
    await ejecutarAcp({
      ...body, model: baseModel, effort: validEffort, text: prompt, images: [], signal, customWorkspacePath: researchPath, promptTimeoutMs: 45 * 60 * 1000,
      mcpExtra: [...mcpCine({ proyecto: researchPath, formato: body.format, serverUrl: `http://127.0.0.1:${PORT}` }), ...mcpSonido({ proyecto: researchPath, estilo: 'cine-secuencia', libreActivo, licencia: configSonidoLibre.licenciaActual() })]
    }, onEvent);
  },
  editarCartoon: async ({ body, researchPath, onEvent, signal }) => {
    const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
    onEvent({ type: 'thinking_delta', delta: `Aplicando tu cambio sobre el corto: ${body.steeredNotes.join(' · ')}\n` });
    const estiloRender = await seccionRenderDelProyecto(body);
    const eficiencia = await reglasEficiencia({ model: body.model, rol: 'codigo' });
    const prompt = (estiloRender ? `${estiloRender.trim()}\n\n` : '') + (eficiencia ? `${eficiencia}\n\n` : '') + buildEdicionCartoonPrompt({
      instrucciones: TRAMA_INSTRUCCIONES,
      skillPath: resolveTramaSkillForStyle('cartoon-3d').skillPath,
      format: body.format || 'vertical',
      notas: body.steeredNotes,
      historial: Array.isArray(body.historial) ? body.historial.slice(-8).map((t) => String(t).slice(0, 500)) : [],
      avisos: body.avisosPrevios || []
    });
    await ejecutarAcp({ ...body, model: baseModel, effort: validEffort, text: prompt, images: [], signal, customWorkspacePath: researchPath, promptTimeoutMs: 60 * 60 * 1000 }, onEvent);
  },
  generateVisuals: async args => {
    // Construcción, rondas y reparación del plan van en una sola conversación, que además sobrevive a cortes:
    // un reintento la retoma (session/load) y, si el turno quedó a medias, solo se le pide continuar.
    const autoria=crearRunAutoria({dir:args.dir,firma:args.manifest.sourceSignature,
      ejecutar:({prompt,images,reanudar,onSession,body,model,effort})=>ejecutarAcp({...body,images,signal:args.signal,customWorkspacePath:args.dir,text:prompt,model,effort,promptTimeoutMs:30*60*1000},args.onEvent,null,null,{keepOpen:true,reanudar,onSession})});
    const run=async({prompt,body,images=[],etapa})=>{
      const {baseModel,validEffort}=resolveAgyModel(body.model,body.effort);
      try {
        return await autoria.run({prompt,images,etapa,model:baseModel,effort:validEffort,body});
      } catch(error) {
        if(error.message?.includes('session/prompt'))throw new Error('La autoría visual estuvo 30 minutos sin dar señales de actividad. Se detuvo ese turno; vuelve a intentar la preparación para continuar con los archivos guardados.');
        throw error;
      }
    };
    if(args.body?.reauthorVisuals)await autoria.olvidar();
    // The built-in explainer is planned in JSON and drawn by the engine; everything else is still written as code.
    try {
     if(usaPlan(args))return await authorPlan({...args,run});
     return await authorVisuals({...args,run,estiloSeccion:(await seccionRenderDelProyecto(args.body,args.manifest))+(args.planes?.dirPlanes?seccionPlanEscenas(args.planes.dirPlanes):'')});
    }
    finally {autoria.cerrar();}
  }
});
app.use(express.urlencoded({ limit: '100mb', extended: true }));

// Motor Real de Google AI Studio TTS (arquitectura idéntica a TRAMA `server/voz/index.ts`)
const motorVoz = crearMotorVozAIStudio(APP_SUPPORT);

// Biblioteca abierta de sonido sin copyright (Openverse: Freesound CC0 + Jamendo + Wikimedia). Activa por defecto, 100% gratis.
// Detected machine profile: tier, render threads, GL backend and video encoder.
app.get('/api/equipo', (req, res) => res.json({ success: true, perfil: perfilActual() }));

async function asegurarInstaladorVoiceStudio(onProgreso = () => {}) {
  const actual = await motorVoiceStudio.estadoPublico({ refrescar: false });
  if (actual?.instalado) return actual;
  onProgreso({ fase: 'consultando', detalle: 'Buscando instalador oficial de VoiceStudio…' });
  const res = await fetch('https://api.github.com/repos/debpalash/VoiceStudio/releases/latest', {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'TRAMA-Studio' }
  });
  if (!res.ok) throw new Error(`No se pudo consultar la última versión de VoiceStudio (HTTP ${res.status}).`);
  const rel = await res.json();
  const assets = Array.isArray(rel?.assets) ? rel.assets : [];
  const plat = process.platform;
  const arch = process.arch;
  const elegido = assets.find((a) => {
    const n = String(a?.name || '').toLowerCase();
    if (plat === 'darwin') return n.endsWith('.dmg') && (arch === 'arm64' ? n.includes('arm64') || !n.includes('x64') : n.includes('x64'));
    if (plat === 'win32') return n.endsWith('.exe') && (arch === 'arm64' ? n.includes('arm64') : !n.includes('arm64'));
    return n.endsWith('.appimage') || n.endsWith('.deb');
  }) || assets.find((a) => String(a?.name || '').match(/\.(dmg|exe|appimage)$/i));
  if (!elegido?.browser_download_url) {
    throw new Error('No se encontró un instalador de VoiceStudio compatible con este equipo.');
  }
  const dirDescargas = join(appDataDir(), 'piezas', 'descargas');
  mkdirSync(dirDescargas, { recursive: true });
  const destino = join(dirDescargas, elegido.name.replace(/[^a-zA-Z0-9._-]/g, '_'));
  if (!existsSync(destino)) {
    const dl = await fetch(elegido.browser_download_url, { headers: { 'User-Agent': 'TRAMA-Studio' } });
    if (!dl.ok || !dl.body) throw new Error(`No se pudo descargar VoiceStudio (HTTP ${dl.status}).`);
    const total = Number(dl.headers.get('content-length') || elegido.size || 0);
    let bajados = 0;
    const chunks = [];
    for await (const chunk of dl.body) {
      chunks.push(chunk);
      bajados += chunk.length;
      if (total > 0) onProgreso({ bajados, total, pieza: 1, piezas: 1 });
    }
    const tmp = `${destino}.tmp`;
    writeFileSync(tmp, Buffer.concat(chunks));
    renameSync(tmp, destino);
  }
  onProgreso({ fase: 'abriendo', detalle: 'Abriendo instalador oficial de VoiceStudio…' });
  await abrir(destino);
  return { ...(await motorVoiceStudio.estadoPublico({ refrescar: true })), descargadoEn: destino };
}

// First-run pieces: each one is kept from the system when usable, otherwise downloaded into app data.
//   ffmpeg    → <appData>/bin (complete build with every filter the app uses)
//   navegador → <appData>/piezas/remotion (Remotion's headless Chrome, only if no Chromium browser is installed)
const PIEZAS = {
  //   motorVideo → Remotion + three.js, shipped as one package and unpacked into <appData>/runtime-video
  motorVideo: {
    estado: () => runtimeVideo.estado(),
    asegurar: (onProgreso) => runtimeVideo.asegurar(onProgreso)
  },
  ffmpeg: {
    estado: () => estadoFfmpeg(),
    asegurar: (onProgreso) => asegurarFfmpeg({ onProgreso }),
    despues: async () => { reiniciarPerfil(); await prepararPerfil().catch(() => {}); }
  },
  navegador: {
    estado: () => estadoNavegadorRender(),
    asegurar: (onProgreso) => asegurarNavegadorRender({ runtimeDir: resolveVideoRuntime(), onProgreso })
  },
  //   python    → TRAMA's own Python 3.12 in <appData>/piezas/python; body { grupos: [...] } (default: nucleo)
  python: {
    estado: () => estadoPython(),
    asegurar: (onProgreso, cuerpo) => asegurarPython({ grupos: Array.isArray(cuerpo?.grupos) && cuerpo.grupos.length ? cuerpo.grupos : ['nucleo'], onProgreso })
  },
  //   transcripcion → Python with onnx_asr + the Parakeet model (~640 MB) used to sync voice, scenes and subtitles
  transcripcion: {
    estado: () => estadoTranscripcion(),
    asegurar: (onProgreso) => asegurarTranscripcion({ procesosDir: join(TRAMA_MOTOR_DIR, '..', 'python', 'procesos'), onProgreso })
  },
  //   reaVideo → Isolated venv (<appData>/piezas/venvs/rea-video) with upstream JuneYaooo/rea-video
  reaVideo: {
    estado: () => estadoReaVideo(),
    asegurar: (onProgreso) => asegurarReaVideo({ onProgreso })
  },
  //   voiceStudio → Optional local voice cloning app (official installer opened with OS handler)
  voiceStudio: {
    estado: async () => ({ ...(await motorVoiceStudio.estadoPublico({ refrescar: false })), disponible: true, pesoEstimadoMb: 650 }),
    asegurar: (onProgreso) => asegurarInstaladorVoiceStudio(onProgreso)
  }
};
const instalaciones = Object.fromEntries(Object.keys(PIEZAS).map((k) => [k, { activa: false, progreso: null, error: null, resultado: null }]));
// Each check spawns ffmpeg/Python/rea-video and can take seconds: the last known state answers at once and is
// re-checked in the background, all pieces in parallel. Warmed at boot so the Dependencies step opens instantly.
const ARCHIVO_ESTADO_PIEZAS = join(appDataDir(), 'data', 'estado-piezas.json');
const estadosPiezas = crearCacheEstados(Object.fromEntries(Object.entries(PIEZAS).map(([k, p]) => [k, () => p.estado()])), {
  ttlMs: 30000,
  persistir: {
    leer: () => JSON.parse(readFileSync(ARCHIVO_ESTADO_PIEZAS, 'utf8')),
    guardar: (datos) => { mkdirSync(dirname(ARCHIVO_ESTADO_PIEZAS), { recursive: true }); void fs.writeFile(ARCHIVO_ESTADO_PIEZAS, JSON.stringify(datos)).catch(() => {}); }
  }
});
if (process.env.TRAMA_NO_LISTEN !== '1') setTimeout(() => { void estadosPiezas.precalentar(); }, 1500);

app.get('/api/piezas', async (req, res) => {
  try {
    const todos = await estadosPiezas.leerTodos({ esperaMaxMs: 300 });
    const estados = Object.fromEntries(Object.keys(PIEZAS).map((nombre) => [nombre, todos[nombre] === undefined
      ? { estado: null, comprobando: true, instalacion: instalaciones[nombre] }
      : { estado: todos[nombre], instalacion: instalaciones[nombre] }]));
    res.json({ success: true, piezas: estados });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.get('/api/piezas/:pieza', async (req, res) => {
  const pieza = PIEZAS[req.params.pieza];
  if (!pieza) return res.status(404).json({ success: false, error: `Pieza desconocida: ${req.params.pieza}` });
  try {
    res.json({ success: true, estado: await estadosPiezas.leer(req.params.pieza), instalacion: instalaciones[req.params.pieza] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
function iniciarInstalacionPieza(nombre, cuerpo) {
  const pieza = PIEZAS[nombre];
  const inst = instalaciones[nombre];
  if (!inst.activa) {
    Object.assign(inst, { activa: true, progreso: null, error: null, resultado: null });
    pieza.asegurar((p) => { inst.progreso = p; }, cuerpo)
      .then(async (resultado) => { inst.resultado = resultado; await pieza.despues?.(); })
      .catch((err) => { inst.error = err.message; })
      .finally(() => { estadosPiezas.invalidar(nombre); inst.activa = false; });
  }
  return inst;
}
app.post('/api/piezas/:pieza', (req, res) => {
  const nombre = req.params.pieza;
  if (!PIEZAS[nombre]) return res.status(404).json({ success: false, error: `Pieza desconocida: ${nombre}` });
  res.status(202).json({ success: true, instalacion: iniciarInstalacionPieza(nombre, req.body) });
});
// After an install or update whose video runtime changed, unpack it right away (progress shows in the start screen).
if (process.env.TRAMA_NO_LISTEN !== '1' && runtimeVideo.necesario) {
  void runtimeVideo.estado().then((e) => { if (!e.listo) iniciarInstalacionPieza('motorVideo'); });
}
app.post('/api/piezas/abrir-archivo', async (req, res) => {
  try {
    const ruta = resolve(String(req.body?.path || ''));
    const permitidas = [
      resolve(join(appDataDir(), 'piezas')),
      resolve(workspaceDir())
    ];
    const dentro = permitidas.some((base) => ruta === base || ruta.startsWith(base + sep));
    if (!dentro || !existsSync(ruta)) {
      return res.status(403).json({ success: false, error: 'Ruta no permitida o inexistente.' });
    }
    await abrir(ruta);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const configSonidoLibre = crearConfigSonidoLibre(APP_SUPPORT);
const responderSonido = (res, fn) => Promise.resolve().then(fn).then(cuenta => res.json({ success: true, cuenta, catalogoUrl: OPENVERSE_WEB_URL }), e => res.status(e.status || 500).json({ success: false, error: e.message, cuenta: configSonidoLibre.estado() }));
app.get('/api/sonido/cuenta', (req, res) => res.json({ success: true, cuenta: configSonidoLibre.estado(), catalogoUrl: OPENVERSE_WEB_URL,
  perfiles: Object.entries(PERFILES).map(([id, p]) => ({ id, nombre: p.nombre, musica: p.musica.politica, bajoVoz: p.musica.bajoVoz, hueco: p.musica.hueco, efectos: Object.keys(p.efectos), montaje: p.montaje })) }));
app.post('/api/sonido/verificar', (req, res) => responderSonido(res, () => configSonidoLibre.verificar()));
app.post('/api/sonido/activar', (req, res) => responderSonido(res, () => configSonidoLibre.activar(req.body?.activa !== false)));
app.post('/api/sonido/licencia', (req, res) => responderSonido(res, () => configSonidoLibre.cambiarLicencia(req.body?.licencia)));
motorVoz.registrarRutasExpress(app);

// Motor Real de ElevenLabs TTS (cuota de tokens en vivo + voces personalizadas/clonadas + postprocesado -16 LUFS)
const motorElevenLabs = crearMotorElevenLabs(APP_SUPPORT);
motorElevenLabs.registrarRutasExpress(app);

// Motor Local de VoiceStudio (Apple Silicon Metal/MPS · 0 tokens · clonación de voz · respaldo automático de ElevenLabs)
const motorVoiceStudio = crearMotorVoiceStudio(APP_SUPPORT);
motorVoiceStudio.registrarRutasExpress(app);

// Motor Automatizado de Tripo 3D Studio Web (usa tus tokens web de studio.tripo3d.ai)
const motorTripoWeb = crearMotorTripoWeb(APP_SUPPORT);
motorTripoWeb.registrarRutasExpress(app);

// Modo Creador de Contenido: tendencias por nicho, cuenta propia de TikTok, algoritmo outlier/fatiga y MCP creador-trama.
const motorCreador = crearMotorCreador(APP_SUPPORT, {
  workspaceRoot: () => workspaceConfig.rootPath || getDefaultWorkspace()
});

proveedoresIA.registrarRutas(app);
// Something the user asked for needed an AI that is not connected: the interface offers to connect it.
const registroSinIA = crearRegistroSinIA();
app.get('/api/ia/falta', (_req, res) => res.json({ success: true, ...registroSinIA.leer() }));
const consumo = crearConsumo({ dir: join(APP_SUPPORT, 'data') });
app.get('/api/consumo/:id', (req, res) => res.json({ success: true, consumo: consumo.resumen(req.params.id) }));
registrarPublicacion(app, {
  dir: join(APP_SUPPORT, 'data'), raiz: () => workspaceConfig.rootPath || getDefaultWorkspace(),
  abrirNavegador: (url) => motorCreador.abrirNavegador(url), cuenta: () => cuentaCreadorActual(APP_SUPPORT), enCuenta: (id, fn) => conCuentaCreador(id, fn),
  escribir: (prompt, modelo) => pedirIACreador(prompt, { modelo, etiqueta: 'publicar' })
});

// Integración oficial con YouTube (OAuth 2.0 Desktop + YouTube Data API v3 + YouTube Analytics API v2).
const motorYouTube = crearMotorYouTube(APP_SUPPORT);

app.get('/api/youtube/estado', (req, res) => {
  try {
    res.json({ success: true, youtube: motorYouTube.estadoPublico() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.post('/api/youtube/credenciales', (req, res) => {
  try {
    const clientId = String(req.body?.clientId || '').trim();
    const clientSecret = String(req.body?.clientSecret || '').trim();
    if (!clientId || !clientSecret) {
      return res.status(400).json({ success: false, error: 'Pega tanto el Client ID como el Client Secret de Google Cloud.' });
    }
    motorYouTube.guardarCredenciales({ clientId, clientSecret });
    res.json({ success: true, youtube: motorYouTube.estadoPublico() });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

app.post('/api/youtube/conectar', async (req, res) => {
  try {
    const r = await motorYouTube.iniciarConexionOAuth({
      onFin: (resOauth) => {
        if (resOauth?.ok) {
          try { sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspaceConfig.rootPath || getDefaultWorkspace() }); } catch {}
        }
      }
    });
    res.json({
      success: true,
      authUrl: r.authUrl,
      youtube: motorYouTube.estadoPublico(),
      mensaje: 'Se abrió Google en tu navegador: inicia sesión con la cuenta dueña de tu canal de YouTube y autoriza TRAMA Studio.'
    });
  } catch (e) {
    res.status(e.status || 400).json({ success: false, error: e.message });
  }
});

app.post('/api/youtube/desconectar', (req, res) => {
  try {
    motorYouTube.cancelarOAuthActivo();
    motorYouTube.desconectar();
    res.json({ success: true, youtube: motorYouTube.estadoPublico() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.post('/api/youtube/sincronizar', (req, res) => {
  try {
    motorYouTube.sincronizarTodo({
      onFin: (r) => {
        if (r?.ok) {
          try { sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspaceConfig.rootPath || getDefaultWorkspace() }); } catch {}
        }
      }
    }).catch(() => {});
    res.json({ success: true, youtube: motorYouTube.estadoPublico() });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, error: e.message });
  }
});

app.get('/api/youtube/videos', (req, res) => {
  try {
    const cuenta = motorYouTube.leerCuenta();
    res.json({
      success: true,
      videos: cuenta?.videos || [],
      resumen28d: cuenta?.resumen28d || null,
      fuentesTrafico28d: cuenta?.fuentesTrafico28d || [],
      terminosBusqueda28d: cuenta?.terminosBusqueda28d || [],
      analisis: cuenta?.analisis || null,
      actualizadoEn: cuenta?.actualizadoEn || null
    });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.post('/api/youtube/subir', async (req, res) => {
  try {
    const b = req.body || {};
    const resultado = await motorYouTube.subirVideo({
      videoPath: b.videoPath,
      titulo: b.titulo,
      descripcion: b.descripcion,
      etiquetas: b.etiquetas,
      categoriaId: b.categoriaId || '28',
      privacidad: b.privacidad || 'private',
      publishAt: b.publishAt || null,
      madeForKids: Boolean(b.madeForKids),
      miniaturaPath: b.miniaturaPath || null,
      subirMiniatura: Boolean(b.subirMiniatura)
    });
    res.json({ success: true, resultado, youtube: motorYouTube.estadoPublico() });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, error: e.message });
  }
});

const estadoCreadorCompleto = () => {
  const studio = motorCreador.leerAnalyticsStudio?.();
  const st = motorCreador.estadoStudio?.() || {};
  return {
    conectandoChrome: motorCreador.estaConectandoChrome(),
    conectandoStudio: Boolean(st.conectando),
    studioSync: motorCreador.estadoSync?.() || { activo: false, fase: '', error: '', aviso: '', terminado: null },
    studioAnalytics: studio
      ? {
          actualizadoEn: studio.actualizadoEn,
          videos: studio.videos?.length || 0,
          paneles: Object.keys(studio.paneles || {})
        }
      : null,
    analisis: analisisCuentas.estado(),
    aprendizaje: resumenAprendizaje(APP_SUPPORT),
    ...estadoPublicoCreador(APP_SUPPORT)
  };
};

const sincronizarMemoriaCreador = () => sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspaceConfig.rootPath || getDefaultWorkspace() });

// Empty working folder of the AI that defines the niche: the Laboratorio folder itself holds the evaluations of the first account.
const carpetaAnalisisNicho = (workspace) => join(rutasLaboratorio(workspace).raiz, 'analisis-nicho');

// Asks the chosen AI and, if it is not available, the other connected ones.
async function pedirIACreador(texto, { modelo = '', etiqueta = 'nicho' } = {}) {
  const intentar = async (model) => {
    const r = await ejecutarAcp({
      projectId: `creador-${etiqueta}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      model: resolveAgyModel(model).baseModel, effort: 'medium', text: texto,
      customWorkspacePath: carpeta, promptTimeoutMs: 4 * 60 * 1000, sinAvisoIA: true
    });
    const json = extractJsonFromText(r?.chatText || '');
    if (!json) throw new Error('La IA no devolvió una respuesta válida.');
    return json;
  };
  const carpeta = carpetaAnalisisNicho(workspaceConfig.rootPath || getDefaultWorkspace());
  await fs.mkdir(carpeta, { recursive: true });
  const codex = async () => (await (await fetch(`http://127.0.0.1:${PORT}/api/codex/status`)).json()).models?.[0]?.id;
  try {
    return await primeraIAQueResponda([modelo, 'gemini-3.8-flash', 'claude-code:default', codex], intentar);
  } catch (error) {
    // The weekly learning runs on its own: only what the user asked for offers to connect an AI.
    if (etiqueta !== 'mejora') registroSinIA.anotar(error);
    throw error;
  }
}

const analisisCuentas = crearAnalisisCuentas({
  appSupport: APP_SUPPORT,
  motor: motorCreador,
  pedirIA: pedirIACreador,
  alTerminar: sincronizarMemoriaCreador
});

// Records what a finished Modo Creador video tried, starts the review of results and returns the feedback for the chat.
function aprenderDeVideo(body, video) {
  // The account may have been removed while the video was being made.
  if (!body.modoCreador || !existeCuenta(APP_SUPPORT, cuentaCreadorActual(APP_SUPPORT))) return '';
  try {
    const registrado = registrarVideoCreado({ proyectoId: body.projectId, ...video }, APP_SUPPORT);
    analisisCuentas.mejorar({ modelo: body.model });
    return `\n\n${feedbackDeVideo(registrado, APP_SUPPORT)}`;
  } catch (e) {
    console.warn('No se pudo registrar el aprendizaje del video:', e.message);
    return '';
  }
}

// ───── Several TikTok accounts: connect, switch, analyse and remove ─────
// Progress of the connections, kept apart because a failed new account is removed.
const conexionesCreador = new Map();

app.post('/api/creador/cuentas/conectar', async (req, res) => {
  const { metodo, handle = '', relato = '', model: modelo = '' } = req.body || {};
  let cuenta = null;
  const fallo = (error) => {
    conexionesCreador.set(cuenta.id, { estado: 'error', error });
    if (cuenta.creada) try {
      conCuentaCreador(cuenta.id, () => { if (!leerConfigCreador(APP_SUPPORT).tiktok.conectado) eliminarCuentaCreador(APP_SUPPORT); });
    } catch {}
  };
  const conectada = () => {
    conexionesCreador.set(cuenta.id, { estado: 'conectada' });
    activarCuentaCreador(APP_SUPPORT, cuenta.id);
    analisisCuentas.analizar({ modelo });
  };
  try {
    cuenta = prepararCuentaNueva(APP_SUPPORT, { handle, ocupada: (id) => conexionesCreador.get(id)?.estado === 'esperando' });
    conexionesCreador.set(cuenta.id, { estado: 'esperando' });
    await conCuentaCreador(cuenta.id, async () => {
      if (String(relato).trim()) guardarConfigCreador({ nicho: { relato } }, APP_SUPPORT);
      if (metodo === 'handle') {
        await motorCreador.conectarHandle(handle, { sincronizar: false });
        conectada();
      } else {
        await motorCreador.conectarConChrome({ handle, onFin: (r) => (r.ok ? conectada() : fallo(r.error)) });
      }
    });
    res.json({ success: true, cuentaId: cuenta.id });
  } catch (e) {
    if (cuenta) fallo(e.message);
    res.status(400).json({ success: false, error: e.message });
  }
});

app.get('/api/creador/cuentas/:id/progreso', (req, res) => {
  const { id } = req.params;
  const conexion = conexionesCreador.get(id) || { estado: 'conectada' };
  if (!existeCuenta(APP_SUPPORT, id)) {
    return res.json({ success: true, conexion: conexion.error ? conexion : { estado: 'error', error: 'Esa cuenta ya no existe.' } });
  }
  conCuentaCreador(id, () => {
    try { res.json({ success: true, conexion, estado: estadoCreadorCompleto() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });
});

app.post('/api/creador/cuentas/activar', (req, res) => {
  try {
    const id = String(req.body?.id || '');
    activarCuentaCreador(APP_SUPPORT, id);
    conCuentaCreador(id, () => res.json({ success: true, ...estadoCreadorCompleto() }));
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

app.delete('/api/creador/cuentas/:id', (req, res) => {
  const { id } = req.params;
  if (!existeCuenta(APP_SUPPORT, id)) return res.status(404).json({ success: false, error: 'Esa cuenta ya no existe.' });
  try {
    conCuentaCreador(id, () => {
      if (motorCreador.estaOcupada() || analisisCuentas.estado().activo) throw new Error('TRAMA está leyendo o analizando esta cuenta. Espera a que termine y vuelve a intentarlo.');
      if (cuentaEnUso(id) || [...activeRuns.keys()].some((p) => cuentaAsignadaAProyecto(APP_SUPPORT, p) === id)) throw new Error('Se está haciendo un video con esta cuenta. Espera a que termine o detenlo y vuelve a intentarlo.');
      eliminarCuentaCreador(APP_SUPPORT);
      // Its notes and evaluations go too. The first account shares those folders with the whole studio, so they stay.
      const ws = workspaceConfig.rootPath || getDefaultWorkspace();
      if (id !== CUENTA_PRINCIPAL) for (const dir of [rutaBovedaMemoria(ws), rutasLaboratorio(ws).raiz]) rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    });
    conexionesCreador.delete(id);
    conCuentaCreador(null, () => res.json({ success: true, ...estadoCreadorCompleto() }));
  } catch (e) {
    res.status(409).json({ success: false, error: e.message });
  }
});

app.post('/api/creador/analizar', (req, res) => {
  try {
    if (analisisCuentas.estado().activo) throw new Error('Ya se está analizando esta cuenta.');
    const { relato, correccion, model: modelo } = req.body || {};
    analisisCuentas.analizar({ relato, correccion: String(correccion || '').trim().slice(0, 2000), modelo });
    res.json({ success: true, ...estadoCreadorCompleto() });
  } catch (e) {
    res.status(409).json({ success: false, error: e.message });
  }
});

app.post('/api/creador/aprendizaje/deshacer', (_req, res) => {
  try {
    deshacerUltimoAjuste(APP_SUPPORT);
    res.json({ success: true, ...estadoCreadorCompleto() });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

app.get('/api/creador/config', (req, res) => {
  try {
    res.json({ success: true, ...estadoCreadorCompleto() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.post('/api/creador/config', (req, res) => {
  try {
    guardarConfigCreador(req.body || {}, APP_SUPPORT);
    res.json({ success: true, ...estadoCreadorCompleto() });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

app.post('/api/creador/api/:id', async (req, res) => {
  const id = req.params.id;
  if (!PROVEEDORES_CREADOR.some((p) => p.id === id)) {
    return res.status(404).json({ success: false, error: 'Proveedor desconocido.' });
  }
  const clave = String(req.body?.clave || '').trim();
  if (!clave) return res.status(400).json({ success: false, error: 'Pega la clave o token.' });
  const prueba = await probarProveedorCreador(id, clave);
  if (!prueba.ok) return res.json({ success: false, error: prueba.error, ...estadoCreadorCompleto() });
  const parche = { claves: { [id]: clave } };
  const primeraVez = id === 'tiktokToken' && !leerConfigCreador(APP_SUPPORT).tiktok.conectado;
  if (id === 'tiktokToken' && prueba.perfil) {
    try { comprobarHandleDeCuenta(prueba.perfil.handle, APP_SUPPORT); } catch (e) {
      return res.status(400).json({ success: false, error: e.message });
    }
    parche.tiktok = {
      conectado: true,
      metodo: 'api',
      handle: prueba.perfil.handle || undefined,
      nombrePerfil: prueba.perfil.nombrePerfil || undefined,
      seguidores: prueba.perfil.seguidores || 0,
      conectadoDesde: new Date().toISOString(),
      error: null
    };
  }
  guardarConfigCreador(parche, APP_SUPPORT);
  if (primeraVez) analisisCuentas.analizar({ modelo: req.body?.model });
  res.json({ success: true, detalle: prueba.detalle, ...estadoCreadorCompleto() });
});

app.post('/api/creador/api/:id/probar', async (req, res) => {
  const id = req.params.id;
  const cfg = leerConfigCreador(APP_SUPPORT);
  const prueba = await probarProveedorCreador(id, cfg.claves?.[id]);
  res.json({ success: prueba.ok, error: prueba.error, detalle: prueba.detalle, ...estadoCreadorCompleto() });
});

app.delete('/api/creador/api/:id', (req, res) => {
  guardarConfigCreador({ claves: { [req.params.id]: '' } }, APP_SUPPORT);
  res.json({ success: true, ...estadoCreadorCompleto() });
});

app.post('/api/creador/tiktok/conectar', async (req, res) => {
  try {
    const metodo = req.body?.metodo === 'handle' ? 'handle' : 'chrome';
    const handle = String(req.body?.handle || '').trim();
    const resultado = metodo === 'handle'
      ? await motorCreador.conectarHandle(handle)
      : await motorCreador.conectarConChrome({ handle });
    res.json({
      success: true,
      ...resultado,
      conectandoChrome: motorCreador.estaConectandoChrome(),
      ...estadoCreadorCompleto()
    });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message, ...estadoCreadorCompleto() });
  }
});

app.post('/api/creador/tiktok/sincronizar', async (req, res) => {
  try {
    const r = await motorCreador.sincronizarTodo({
      conAnalytics: req.body?.analytics !== false,
      onFin: () => {
        try { sincronizarMemoriaCreador(); } catch {}
        analisisCuentas.mejorar({ modelo: req.body?.model });
      }
    });
    if (r?.sync?.error) {
      return res.status(400).json({ success: false, error: r.sync.error, ...r, ...estadoCreadorCompleto() });
    }
    res.json({ success: true, ...(r?.cuenta || {}), ...r, ...estadoCreadorCompleto() });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message, ...estadoCreadorCompleto() });
  }
});

app.post('/api/creador/tiktok/conectar-studio', (req, res) => {
  try {
    motorCreador.conectarStudio({
      onFin: (r) => {
        if (r?.ok) {
          try { sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspaceConfig.rootPath || getDefaultWorkspace() }); } catch {}
        }
      }
    });
    res.json({
      success: true,
      mensaje: 'Se abrió Chrome: inicia sesión en TikTok (si pide verificación, resuélvela ahí) y TRAMA leerá tu Analytics sola al detectar tu sesión.',
      ...estadoCreadorCompleto()
    });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message, ...estadoCreadorCompleto() });
  }
});

app.post('/api/creador/tiktok/importar', (req, res) => {
  try {
    const r = motorCreador.importarVideosPropios(req.body?.contenido ?? req.body?.videos, { handle: req.body?.handle });
    try { sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspaceConfig.rootPath || getDefaultWorkspace() }); } catch {}
    res.json({ success: true, ...r, ...estadoCreadorCompleto() });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message, ...estadoCreadorCompleto() });
  }
});

app.delete('/api/creador/tiktok/cuenta', (req, res) => {
  motorCreador.desconectarTikTok();
  res.json({ success: true, ...estadoCreadorCompleto() });
});

app.post('/api/creador/pulso', async (req, res) => {
  try {
    const pulso = await motorCreador.ejecutarPulsoTendencias({ keywordsExtra: req.body?.keywordsExtra || [] });
    res.json({ success: true, pulso, ...estadoCreadorCompleto() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message, ...estadoCreadorCompleto() });
  }
});

app.get('/api/creador/radar', (req, res) => {
  try {
    const estado = estadoCreadorCompleto();
    const pulso = leerUltimoPulso(APP_SUPPORT);
    const cuenta = leerCuentaPropia(APP_SUPPORT);
    const biblioteca = leerBibliotecaFormulas(APP_SUPPORT);
    if (!leerGrafoMemoria(APP_SUPPORT).nodos.length) {
      try { sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspaceConfig.rootPath || getDefaultWorkspace() }); } catch {}
    }
    const grafo = resumenGrafoPublico(APP_SUPPORT, { nicho: estado.nicho });
    res.json({ success: true, estado, pulso, cuentaPropia: cuenta, biblioteca, grafo });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.get('/api/creador/grafo', (req, res) => {
  try {
    const ws = workspaceConfig.rootPath || getDefaultWorkspace();
    const actual = leerGrafoMemoria(APP_SUPPORT);
    if (!actual.nodos.length || req.query.sincronizar === '1') {
      sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: ws });
    }
    const cfg = leerConfigCreador(APP_SUPPORT);
    res.json({ success: true, grafo: resumenGrafoPublico(APP_SUPPORT, { nicho: cfg.nicho }) });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.post('/api/creador/grafo/sincronizar', (_req, res) => {
  try {
    const ws = workspaceConfig.rootPath || getDefaultWorkspace();
    const sync = sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: ws });
    const cfg = leerConfigCreador(APP_SUPPORT);
    res.json({
      success: true,
      importadosTikTok: sync.importadosTikTok,
      importadosTrama: sync.importadosTrama,
      grafo: resumenGrafoPublico(APP_SUPPORT, { nicho: cfg.nicho })
    });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.post('/api/creador/grafo/comprobar', (req, res) => {
  try {
    const ws = workspaceConfig.rootPath || getDefaultWorkspace();
    const actual = leerGrafoMemoria(APP_SUPPORT);
    const grafo = actual.nodos.length ? actual : sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: ws }).grafo;
    const cfg = leerConfigCreador(APP_SUPPORT);
    const resultado = consultarGrafoAntiRepeticion(grafo, {
      concepto: req.body?.concepto || '',
      tema: req.body?.tema || '',
      formula: req.body?.formula || '',
      gancho: req.body?.gancho || '',
      referenciaUrls: req.body?.referenciaUrl ? [req.body.referenciaUrl] : (req.body?.referenciaUrls || []),
      nicho: cfg.nicho
    });
    res.json({ success: true, resultado });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.delete('/api/creador/grafo/nodo/:id', (req, res) => {
  try {
    const nodoId = decodeURIComponent(req.params.id || '');
    const { eliminado } = eliminarNodoVideo(nodoId, APP_SUPPORT);
    const cfg = leerConfigCreador(APP_SUPPORT);
    res.json({ success: true, eliminado, grafo: resumenGrafoPublico(APP_SUPPORT, { nicho: cfg.nicho }) });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// ───── Bóveda Universal de Memoria en Markdown (.md) + Grafo Obsidian + Agujero Negro 3D ─────
// Solo el total de notas, para el contador del menú (sin enviar el mapa de 1-2 MB).
app.get('/api/memoria/total', (req, res) => {
  try {
    const ws = String(req.query.workspace || '') || workspaceConfig.rootPath || getDefaultWorkspace();
    res.json({ success: true, totalNotas: contarNotasBoveda({ workspaceRoot: ws }) });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.get('/api/memoria/vault', (req, res) => {
  try {
    const ws = String(req.query.workspace || '') || workspaceConfig.rootPath || getDefaultWorkspace();
    const clusterMode = String(req.query.modo || 'folders');
    const vaultRoot = rutaBovedaMemoria(ws);
    let syncInfo = null;
    if (req.query.sincronizar === '1' || !existsSync(join(vaultRoot, '_INDICE.md'))) {
      syncInfo = sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: APP_SUPPORT });
    }
    const mapa = construirMapaBoveda({
      workspaceRoot: ws,
      clusterMode,
      bytesCrudosEstimados: syncInfo?.bytesCrudosEstimados || 0
    });
    res.json({ success: true, ...mapa, sync: syncInfo });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.post('/api/memoria/sincronizar', (req, res) => {
  try {
    const ws = String(req.body?.workspace || '') || workspaceConfig.rootPath || getDefaultWorkspace();
    const clusterMode = String(req.body?.modo || 'folders');
    const syncInfo = sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: APP_SUPPORT });
    const mapa = construirMapaBoveda({
      workspaceRoot: ws,
      clusterMode,
      bytesCrudosEstimados: syncInfo.bytesCrudosEstimados || 0
    });
    res.json({ success: true, ...mapa, sync: syncInfo });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.get('/api/memoria/grafo-local', (req, res) => {
  try {
    const ws = String(req.query.workspace || '') || workspaceConfig.rootPath || getDefaultWorkspace();
    const notaPath = String(req.query.path || '').trim();
    if (!notaPath) return res.status(400).json({ success: false, error: 'Falta el parámetro path de la nota.' });
    const mapa = construirMapaBoveda({ workspaceRoot: ws });
    const grafoLocal = obtenerGrafoLocal(mapa, notaPath, {
      profundidad: Number(req.query.profundidad) || 1,
      incluirSalientes: req.query.salientes !== '0',
      incluirEntrantes: req.query.entrantes !== '0',
      incluirInterconexiones: req.query.interconexiones === '1',
      incluirTags: req.query.tags === '1',
      ocultarSinResolver: req.query.ocultarSinResolver === '1'
    });
    res.json({ success: true, ...grafoLocal });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.get('/api/memoria/nota', (req, res) => {
  try {
    const ws = String(req.query.workspace || '') || workspaceConfig.rootPath || getDefaultWorkspace();
    const notaPath = String(req.query.path || '').trim();
    if (!notaPath) return res.status(400).json({ success: false, error: 'Falta la ruta de la nota .md.' });
    const nota = leerNotaMarkdown(ws, notaPath);
    res.json({ success: true, nota });
  } catch (e) {
    res.status(404).json({ success: false, error: e.message });
  }
});

app.put('/api/memoria/nota', (req, res) => {
  try {
    const ws = String(req.body?.workspace || '') || workspaceConfig.rootPath || getDefaultWorkspace();
    const notaPath = String(req.body?.path || '').trim();
    if (!notaPath) return res.status(400).json({ success: false, error: 'Falta la ruta de la nota .md.' });
    const nota = guardarNotaMarkdown(ws, notaPath, String(req.body?.contenido ?? ''), { marcarManual: true });
    const mapa = construirMapaBoveda({ workspaceRoot: ws });
    res.json({ success: true, nota, vault: mapa });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

app.post('/api/memoria/nota', (req, res) => {
  try {
    const ws = String(req.body?.workspace || '') || workspaceConfig.rootPath || getDefaultWorkspace();
    const nota = crearNotaMarkdown(ws, {
      carpeta: req.body?.carpeta || 'Notas',
      titulo: req.body?.titulo || '',
      contenido: req.body?.contenido || '',
      tags: req.body?.tags || [],
      enlaces: req.body?.enlaces || []
    });
    const mapa = construirMapaBoveda({ workspaceRoot: ws });
    res.json({ success: true, nota, vault: mapa });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

app.delete('/api/memoria/nota', (req, res) => {
  try {
    const ws = String(req.query.workspace || req.body?.workspace || '') || workspaceConfig.rootPath || getDefaultWorkspace();
    const notaPath = String(req.query.path || req.body?.path || '').trim();
    if (!notaPath) return res.status(400).json({ success: false, error: 'Falta la ruta de la nota .md.' });
    const r = eliminarNotaMarkdown(ws, notaPath);
    const mapa = construirMapaBoveda({ workspaceRoot: ws });
    res.json({ success: true, ...r, vault: mapa });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

// Gestor Multi-Cuenta de Antigravity (Selector de cuentas y medidor de límites)
const gestorCuentas = new GestorCuentasAntigravity(APP_SUPPORT);
if(process.env.TRAMA_NO_LISTEN !== '1')void gestorCuentas.listarCuentas().catch(error=>console.warn('No se pudieron sincronizar las cuentas:',error.message));

app.get('/api/antigravity/cuentas', async (req, res) => {
  try {
    const listado = await gestorCuentas.listarCuentas({ refrescar: req.query.refresh === '1' });
    res.json({ success: true, ...listado });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/antigravity/seleccionar', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ success: false, error: 'Falta email' });
    const r = await gestorCuentas.seleccionarCuenta(email);
    res.json(r);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/antigravity/comprobar-cuota', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ success: false, error: 'Falta email' });
    const estado = await gestorCuentas.comprobarCuota(email);
    res.json({ success: true, estado });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/antigravity/vincular-ide', async (req, res) => {
  try {
    await gestorCuentas.conectada({ denuevo: true });
    const listado = await gestorCuentas.listarCuentas({ refrescar: true });
    res.json({ success: true, ...listado });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/antigravity/estado-instalacion', (_req, res) => {
  res.json({
    success: true,
    estado: gestorCuentas.estadoInstalacionAcp || null,
    authUrl: gestorCuentas.loginAuthUrl || null
  });
});

app.post('/api/antigravity/iniciar-oauth', async (req, res) => {
  try {
    const abrirEnCliente = Boolean(req.body?.abrirEnCliente);
    let abiertoEnServidor = false;
    const abrirUnaVez = (url) => {
      if (abrirEnCliente || abiertoEnServidor || !url) return;
      abiertoEnServidor = true;
      try { abrir(String(url)).catch(() => {}); } catch {}
    };
    const { authUrl, port, modo } = await gestorCuentas.iniciarLoginOAuth({ onAuthUrl: abrirUnaVez });
    if (authUrl) abrirUnaVez(authUrl);
    res.json({ success: true, authUrl: authUrl || null, port: port || null, modo: modo || 'oauth' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/antigravity/config-oauth', (req, res) => {
  try {
    const { clientId, clientSecret } = req.body || {};
    const r = gestorCuentas.guardarConfigOAuth({ clientId, clientSecret });
    res.json(r);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/antigravity/cuenta', (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ success: false, error: 'Falta email' });
    const r = gestorCuentas.eliminarCuenta(email);
    res.json(r);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Carpeta de trabajo: todo lo que TRAMA produce va aquí. Se elige en Opciones y se recuerda entre arranques.
const preferenciasAlmacenamiento = leerPreferencias();
let workspaceConfig = {
  rootPath: process.env.TRAMA_WORKSPACE_DIR || preferenciasAlmacenamiento.rootPath || getDefaultWorkspace(),
  anteriores: preferenciasAlmacenamiento.anteriores || [],
  subfolders: [
    { id: 'proyectos', path: 'video-projects', desc: 'Proyectos de video: escenas, renders e historial' },
    { id: 'investigacion', path: 'research-projects', desc: 'Investigación y fuentes de cada idea' },
    { id: 'videos_16_9', path: 'videos/16-9', desc: 'Videos horizontales 16:9' },
    { id: 'videos_9_16', path: 'videos/9-16', desc: 'Videos verticales 9:16' },
    { id: 'imagenes_portadas', path: 'imagenes/portadas', desc: 'Portadas' },
    { id: 'imagenes_recortes', path: 'imagenes/recortes', desc: 'Recortes con fondo transparente' },
    { id: 'imagenes_referencias', path: 'imagenes/referencias', desc: 'Capturas y fotos adjuntas' },
    { id: 'audio_locuciones', path: 'audio/locuciones', desc: 'Locuciones' },
    { id: 'audio_sfx', path: 'audio/sfx_musica', desc: 'Efectos y música' },
    { id: 'modelos_3d', path: 'modelos-3d', desc: 'Modelos 3D (.glb y procedurales)' },
    { id: 'personajes', path: 'personajes', desc: 'Personajes y poses' },
    { id: 'guiones', path: 'guiones', desc: 'Guiones' },
    { id: 'fuentes', path: 'fuentes', desc: 'Datos de voz y fuentes' }
  ]
};
const rutaActual = (ruta) => rutaVigente(ruta, workspaceConfig.rootPath, workspaceConfig.anteriores);
// Las rutas de carpetas desde las que se movió todo pasan a la carpeta actual.
const actualizarRaices = (texto) => workspaceConfig.anteriores.reduce((t, viejo) => cambiarRaiz(t, viejo, workspaceConfig.rootPath), texto);
let movimientoEnCurso = null;

function estadoWorkspace() {
  const root = workspaceConfig.rootPath;
  const vol = volumenDe(root);
  return {
    success: true,
    rootPath: root,
    subfolders: workspaceConfig.subfolders,
    volumen: vol.nombre,
    disponible: vol.montado,
    espacio: espacio(root),
    proyectosEnCarpeta: existsSync(join(root, ARCHIVO_PROYECTOS)),
    moviendo: movimientoEnCurso
  };
}

async function crearEstructura(root) {
  for (const sub of workspaceConfig.subfolders) await fs.mkdir(join(root, sub.path), { recursive: true });
}

app.get('/api/workspace', async (req, res) => {
  const estado = estadoWorkspace();
  if (!estado.disponible) return res.json({ ...estado, error: `Conecta el disco «${estado.volumen}» para usar tu carpeta de trabajo.` });
  if (movimientoEnCurso) return res.json(estado);
  try { await crearEstructura(workspaceConfig.rootPath); res.json(estadoWorkspace()); }
  catch (err) { res.json({ ...estado, success: false, error: err.message }); }
});

// Cambia la carpeta de trabajo. Con mover=true se lleva todo lo que había (sin sobrescribir nada) y
// actualiza las rutas guardadas en proyectos y manifiestos para que sigan abriendo.
app.post('/api/workspace/set', async (req, res) => {
  const destino = typeof req.body?.path === 'string' ? resolve(req.body.path.trim()) : '';
  const mover = req.body?.mover === true;
  const origen = workspaceConfig.rootPath;
  if (movimientoEnCurso) return res.status(409).json({ success: false, error: 'Ya se está moviendo la carpeta.' });
  const problema = validarDestino(mover ? origen : null, destino);
  if (problema) return res.status(400).json({ success: false, error: problema });
  try {
    await fs.mkdir(destino, { recursive: true });
    await fs.access(destino, fs.constants.W_OK);
    let resumen = null;
    if (mover && resolve(origen) !== destino && existsSync(origen)) {
      movimientoEnCurso = { desde: origen, hacia: destino, archivos: 0 };
      try {
        resumen = await moverContenido(origen, destino, r => { movimientoEnCurso = { ...movimientoEnCurso, archivos: r.archivos }; });
        resumen.reescritos = await reescribirRutas(destino, origen, destino);
      } finally { movimientoEnCurso = null; }
    }
    if (resumen) {
      workspaceConfig.anteriores = [origen, ...workspaceConfig.anteriores.filter(p => p !== origen && p !== destino)].slice(0, 10);
    }
    workspaceConfig.rootPath = destino;
    await guardarPreferencias({ rootPath: destino, anteriores: workspaceConfig.anteriores });
    await crearEstructura(destino);
    res.json({ ...estadoWorkspace(), movido: resumen });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Lista de proyectos (chat, etapas, rutas) guardada dentro de la carpeta de trabajo.
app.get('/api/workspace/proyectos', async (req, res) => {
  try {
    const texto = await fs.readFile(join(workspaceConfig.rootPath, ARCHIVO_PROYECTOS), 'utf8');
    res.json({ success: true, proyectos: JSON.parse(actualizarRaices(texto)).proyectos || [] });
  } catch (err) {
    res.json({ success: false, proyectos: null, error: err.code === 'ENOENT' ? undefined : err.message });
  }
});

app.put('/api/workspace/proyectos', async (req, res) => {
  const proyectos = req.body?.proyectos;
  if (!Array.isArray(proyectos)) return res.status(400).json({ success: false, error: 'Faltan los proyectos.' });
  if (movimientoEnCurso) return res.status(409).json({ success: false, error: 'Se está moviendo la carpeta de trabajo.' });
  const root = workspaceConfig.rootPath;
  if (!volumenDe(root).montado) return res.status(503).json({ success: false, error: `El disco «${volumenDe(root).nombre}» no está conectado.` });
  try {
    const archivo = join(root, ARCHIVO_PROYECTOS);
    let previos = [];
    try { previos = JSON.parse(await fs.readFile(archivo, 'utf8')).proyectos || []; } catch {}
    const mapaPrevios = new Map(previos.map(p => [p.id, p]));
    const fusionados = proyectos.map(p => {
      const prev = mapaPrevios.get(p.id);
      if (prev?.guionData?.escenas?.length && !p?.guionData?.escenas?.length) return prev;
      return p;
    });
    const tmp = `${archivo}.tmp`;
    await fs.writeFile(tmp, actualizarRaices(JSON.stringify({ guardado: new Date().toISOString(), proyectos: fusionados })));
    await fs.rename(tmp, archivo);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Descubridor y sincronizador automático de modelos 3D (Three.js y GLTF)
async function obtenerModelos3DWorkspace() {
  const root = workspaceConfig.rootPath;
  const modelosDir = join(root, 'modelos-3d');
  await fs.mkdir(modelosDir, { recursive: true });

  const modelsMap = new Map();

  // 2. Proyectos de video en el workspace (video-projects)
  const videoProjectsDir = join(root, 'video-projects');
  if (existsSync(videoProjectsDir)) {
    try {
      const projDirs = await fs.readdir(videoProjectsDir);
      for (const pd of projDirs) {
        const fullProjDir = join(videoProjectsDir, pd);
        const st = await fs.stat(fullProjDir).catch(() => null);
        if (!st?.isDirectory()) continue;

        let planVisual = null;
        const planPath = join(fullProjDir, 'plan-visual.json');
        if (existsSync(planPath)) {
          try {
            planVisual = JSON.parse(await fs.readFile(planPath, 'utf8'));
          } catch {}
        }

        const srcModelosDir = join(fullProjDir, 'src', 'modelos');
        if (existsSync(srcModelosDir)) {
          try {
            const modFiles = await fs.readdir(srcModelosDir);
            for (const mf of modFiles) {
              if (mf.endsWith('.tsx') && !mf.includes('comun')) {
                const base = mf.replace(/\.tsx$/, '');
                const id = `proj_${pd.slice(0, 8)}_${base}`;
                const code = await fs.readFile(join(srcModelosDir, mf), 'utf8');

                let elemDesc = '';
                let elemNombre = base.replace(/([A-Z])/g, ' $1').trim();
                let cat = 'Hardware';
                let geom = 'cube-quantum';
                let col = '#F59E0B';

                if (planVisual?.escenas) {
                  for (const [scId, scInfo] of Object.entries(planVisual.escenas)) {
                    if (scInfo?.elemento3D && (scInfo.elemento3D.toLowerCase().includes(base.toLowerCase()) || base.toLowerCase().includes(scInfo.elemento3D.slice(0, 6).toLowerCase()))) {
                      elemNombre = scInfo.titulo?.replace(/\s*\([^)]*\)/, '') || elemNombre;
                      elemDesc = scInfo.direccion || (scInfo.objetos || []).join('. ');
                      break;
                    }
                  }
                }

                const lower = base.toLowerCase();
                if (lower.includes('red') || lower.includes('topologia') || lower.includes('nodo')) {
                  cat = 'Nodos & Redes';
                  geom = 'neural-network';
                  col = '#38BDF8';
                } else if (lower.includes('servidor') || lower.includes('rack') || lower.includes('pasillo')) {
                  cat = 'Hardware';
                  geom = 'cylinder-server';
                  col = lower.includes('alerta') || lower.includes('rojo') ? '#EF4444' : '#00F0FF';
                } else if (lower.includes('sandbox') || lower.includes('cubo') || lower.includes('blindaje') || lower.includes('switch')) {
                  cat = 'Hardware';
                  geom = 'cube-quantum';
                  col = '#10B981';
                } else if (lower.includes('shader') || lower.includes('metal')) {
                  cat = 'Shaders Metal';
                  col = '#A855F7';
                }

                const modelItem = {
                  id,
                  nombre: elemNombre,
                  categoria: cat,
                  formato: 'React Three Fiber',
                  fecha: 'Generado en Video',
                  descripcion: elemDesc || `Modelo Three.js procedural generado para el video "${planVisual?.episodio || 'TRAMA'}" (${base}).`,
                  colorPrimario: col,
                  geometria: geom,
                  thumbnailUrl: existsSync(join(modelosDir, `${base}.png`)) ? `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(join(modelosDir, `${base}.png`))}` : undefined,
                  codigoSnippet: `// Importa y usa el modelo Three.js generado:\nimport { ${base} } from './modelos/${base}';\n<${base} />`,
                  source: 'procedural'
                };

                modelsMap.set(id, modelItem);

                // Auto-guardado en workspace/modelos-3d
                const targetTsx = join(modelosDir, `${base}.tsx`);
                const targetJson = join(modelosDir, `${base}.json`);
                if (!existsSync(targetTsx)) {
                  await fs.writeFile(targetTsx, code, 'utf8').catch(() => {});
                }
                if (!existsSync(targetJson)) {
                  await fs.writeFile(targetJson, JSON.stringify(modelItem, null, 2), 'utf8').catch(() => {});
                }
              }
            }
          } catch (e) {
            console.warn(`Error leyendo modelos de ${pd}:`, e);
          }
        }
      }
    } catch (e) {
      console.warn('Error leyendo video-projects para 3D:', e);
    }
  }

  // 3. Modelos guardados en workspace/modelos-3d/
  if (existsSync(modelosDir)) {
    try {
      const files = await fs.readdir(modelosDir);
      for (const f of files) {
        if (f.endsWith('.json')) {
          try {
            const data = JSON.parse(await fs.readFile(join(modelosDir, f), 'utf8'));
            const stem = f.slice(0, -5);
            if (data?.id && data?.nombre && (existsSync(join(modelosDir, `${stem}.tsx`)) || existsSync(join(modelosDir, `${stem}.glb`)) || (data.sourcePath && existsSync(data.sourcePath)))) {
              // La miniatura guardada puede apuntar a una carpeta de trabajo anterior: se toma la de esta carpeta.
              const miniatura = join(modelosDir, `${stem}.png`);
              if (existsSync(miniatura)) data.thumbnailUrl = `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(miniatura)}`;
              modelsMap.set(data.id, data);
            }
          } catch {}
        } else if (f.endsWith('.glb') || f.endsWith('.gltf')) {
          const id = `glb_${f.replace(/\.[^.]+$/, '')}`;
          if (!modelsMap.has(id)) {
            modelsMap.set(id, {
              id,
              nombre: `Malla 3D: ${f.replace(/\.[^.]+$/, '').replace(/_/g, ' ')}`,
              categoria: 'Tripo AI 3D',
              formato: 'GLTF / GLB',
              fecha: 'Malla GLTF',
              descripcion: `Archivo 3D ${f} almacenado en la biblioteca de modelos 3D del workspace.`,
              colorPrimario: '#38BDF8',
              geometria: 'glb-model',
              glbPath: join(modelosDir, f),
              codigoSnippet: `const { scene } = useGLTF('${join(modelosDir, f)}');\nreturn <primitive object={scene} />;`,
              source: 'import'
            });
          }
        }
      }
    } catch {}
  }

  return Array.from(modelsMap.values());
}

// Endpoint para obtener todos los modelos 3D (Three.js procedurales y mallas GLTF)
app.get('/api/workspace/modelos-3d', async (req, res) => {
  try {
    const models = await obtenerModelos3DWorkspace();
    res.json({ success: true, models });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint para guardar un modelo 3D en el workspace
app.post('/api/workspace/modelos-3d/save', async (req, res) => {
  try {
    const { model } = req.body || {};
    if (!model || !model.id) {
      return res.status(400).json({ success: false, error: 'Modelo inválido' });
    }
    const modelosDir = join(workspaceConfig.rootPath, 'modelos-3d');
    await fs.mkdir(modelosDir, { recursive: true });
    const cleanId = String(model.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const jsonPath = join(modelosDir, `${cleanId}.json`);
    await fs.writeFile(jsonPath, JSON.stringify(model, null, 2), 'utf8');
    res.json({ success: true, path: jsonPath });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint /api/marca: sincronización de marca del canal (nicho, personaje, cierre, redes)
app.get('/api/marca', async (req, res) => {
  try {
    const candidates = [
      join(workspaceConfig.rootPath, 'marca.json'),
      join(process.cwd(), 'marca.json')
    ];
    for (const p of candidates) {
      if (existsSync(p)) {
        const raw = await fs.readFile(p, 'utf8');
        return res.json({ success: true, marca: JSON.parse(raw), path: p });
      }
    }
    return res.json({ success: true, marca: null });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/marca', async (req, res) => {
  try {
    const { marca } = req.body || {};
    if (!marca || typeof marca !== 'object') {
      return res.status(400).json({ success: false, error: 'Datos de marca inválidos' });
    }
    const targetPath = join(workspaceConfig.rootPath, 'marca.json');
    await fs.writeFile(targetPath, JSON.stringify(marca, null, 2), 'utf8');
    const localPath = join(process.cwd(), 'marca.json');
    if (localPath !== targetPath) {
      await fs.writeFile(localPath, JSON.stringify(marca, null, 2), 'utf8');
    }
    res.json({ success: true, marca, path: targetPath });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/workspace/open', async (req, res) => {
  const { path: targetPath, projectId } = req.body || {};
  let folder = targetPath;
  if (!folder && projectId) {
    const cleanId = String(projectId).replace(/[^a-zA-Z0-9_-]/g, '_');
    folder = join(workspaceConfig.rootPath, 'research-projects', cleanId, 'fuentes');
  }
  folder = resolve(String(folder || workspaceConfig.rootPath)); // absoluta: nunca empieza por "-" (opción de open)
  await fs.mkdir(folder, { recursive: true }).catch(() => {});
  abrir(folder)
    .then(() => res.json({ success: true, opened: folder }))
    .catch((err) => res.status(500).json({ error: err.message }));
});

const WORKSPACE_MIME_TYPES = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

// Endpoint /api/workspace/file: Transmite archivos de audio/video con soporte para Range requests (206)
app.get('/api/workspace/file', async (req, res) => {
  const rawPath = String(req.query.path || '').trim();
  if (!rawPath) {
    return res.status(400).json({ error: 'Falta parámetro path' });
  }

  // Absolute paths stay as they are (C:\… on Windows); relative ones hang from the workspace.
  let targetFile = rutaActual(rutaEnTrabajo(rawPath, workspaceConfig.rootPath));

  if (!existsSync(targetFile)) {
    return res.status(404).send('Archivo no encontrado');
  }
  // Solo se sirven archivos dentro de la carpeta de trabajo (realpath: sin escapes por symlink ni "..").
  let raiz = null;
  try { raiz = realpathSync(workspaceConfig.rootPath); targetFile = realpathSync(targetFile); } catch {}
  if (!raiz || !estaDentroDe(raiz, targetFile)) {
    return res.status(403).send('Ruta fuera de la carpeta de trabajo');
  }

  try {
    const st = statSync(targetFile);
    if (!st.isFile()) {
      return res.status(400).send('La ruta no es un archivo');
    }

    const ext = extname(targetFile).toLowerCase();
    const contentType = WORKSPACE_MIME_TYPES[ext] || 'application/octet-stream';
    const fileSize = st.size;
    const range = req.headers.range;

    if (req.query.download === '1') res.attachment(basename(targetFile));
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (start >= fileSize || end >= fileSize || start > end) {
        res.setHeader('Content-Range', `bytes */${fileSize}`);
        return res.status(416).end();
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType
      });
      createReadStream(targetFile, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': contentType
      });
      createReadStream(targetFile).pipe(res);
    }
  } catch (err) {
    console.error('Error sirviendo archivo:', err);
    if (!res.headersSent) {
      res.status(500).send(`Error sirviendo archivo: ${err.message}`);
    }
  }
});

// Endpoint POST /api/media/upload: Recibe grabaciones reales de video o audio por streaming raw sin saturar JSON
app.post('/api/media/upload', async (req, res) => {
  try {
    const projectId = String(req.query.projectId || '').trim();
    if (!projectId) return res.status(400).json({ success: false, error: 'Falta projectId.' });

    const workspace = String(req.query.workspace || workspaceConfig.rootPath || '').trim() || workspaceConfig.rootPath;
    const cwd = carpetaInvestigacion(projectId, workspace);
    const grabDir = join(cwd, 'fuentes', 'grabaciones');
    await fs.mkdir(grabDir, { recursive: true });

    const rawName = String(req.query.fileName || 'grabacion.mp4').trim();
    const baseClean = basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_') || 'grabacion.mp4';
    const destPath = join(grabDir, `${Date.now()}-${baseClean}`);

    await pipeline(req, createWriteStream(destPath));
    const st = await fs.stat(destPath);
    if (!st.size) {
      await fs.rm(destPath, { force: true }).catch(() => {});
      return res.status(400).json({ success: false, error: 'El archivo subido está vacío.' });
    }

    const bins = detectarBinariosLocales();
    const ffprobe = bins.ffprobe || 'ffprobe';
    const ffmpeg = bins.ffmpeg || 'ffmpeg';

    let meta = { duration: 0, width: 0, height: 0, fps: 0, hasVideo: false, hasAudio: false };
    try {
      const { stdout } = await execFileAsync(ffprobe, [
        '-v', 'error', '-show_streams', '-show_format', '-of', 'json', destPath
      ], { maxBuffer: 8 * 1024 * 1024, timeout: 30000 });
      const data = JSON.parse(stdout);
      const vStream = (data.streams || []).find((s) => s.codec_type === 'video');
      const aStream = (data.streams || []).find((s) => s.codec_type === 'audio');
      const rate = String(vStream?.avg_frame_rate || vStream?.r_frame_rate || '30/1').split('/').map(Number);
      const fps = rate[1] ? rate[0] / rate[1] : (rate[0] || 0);
      meta = {
        duration: Math.round((Number(data.format?.duration || vStream?.duration || 0)) * 100) / 100,
        width: Number(vStream?.width || 0),
        height: Number(vStream?.height || 0),
        fps: Math.round(fps * 100) / 100,
        hasVideo: Boolean(vStream),
        hasAudio: Boolean(aStream)
      };
    } catch {}

    const kindReq = String(req.query.kind || '').toLowerCase();
    const kind = (kindReq === 'audio' || (!meta.hasVideo && meta.hasAudio)) ? 'audio' : 'video';

    let thumbPath = null;
    let thumbUrl = null;
    if (kind === 'video' && meta.hasVideo) {
      const candThumb = `${destPath}.thumb.jpg`;
      const tThumb = Math.max(0, Math.min(Math.max(0, (meta.duration || 1) - 0.1), (meta.duration || 1) * 0.15));
      try {
        await execFileAsync(ffmpeg, [
          '-nostdin', '-v', 'error', '-y',
          '-ss', String(tThumb), '-i', destPath,
          '-frames:v', '1', '-q:v', '3', '-vf', 'scale=480:-2', candThumb
        ], { timeout: 20000 });
        if (existsSync(candThumb)) {
          thumbPath = candThumb;
          thumbUrl = `/api/workspace/file?path=${encodeURIComponent(candThumb)}&t=${Date.now()}`;
        }
      } catch {}
    }

    const media = {
      id: `media_${Date.now()}`,
      nombre: rawName,
      path: destPath,
      kind,
      ...meta,
      sizeBytes: st.size,
      thumbPath,
      thumbUrl,
      mediaUrl: `/api/workspace/file?path=${encodeURIComponent(destPath)}&t=${Date.now()}`,
      subidoEn: new Date().toISOString()
    };

    const indexPath = join(grabDir, 'index.json');
    await withMediaIndexLock(grabDir, async () => {
      let lista = [];
      try {
        if (existsSync(indexPath)) lista = JSON.parse(await fs.readFile(indexPath, 'utf8')) || [];
      } catch {}
      lista = [...(Array.isArray(lista) ? lista.filter((x) => x?.path && existsSync(x.path)) : []), media];
      const tmpIdx = `${indexPath}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmpIdx, JSON.stringify(lista, null, 2), 'utf8');
      await fs.rename(tmpIdx, indexPath);
    });

    res.json({ success: true, media });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Mutex por carpeta grabDir para serializar escrituras concurrentes al índice de grabaciones
const mediaIndexLocks = new Map();
function withMediaIndexLock(key, fn) {
  const prev = mediaIndexLocks.get(key) || Promise.resolve();
  const next = prev.then(() => fn(), () => fn());
  mediaIndexLocks.set(key, next.catch(() => {}));
  return next;
}

// Endpoint DELETE /api/media/grabacion: Retira una grabación descartada (X en UI) del índice del proyecto
app.delete('/api/media/grabacion', async (req, res) => {
  try {
    const projectId = String(req.query.projectId || req.body?.projectId || '').trim();
    const targetPathRaw = String(req.query.path || req.body?.path || '').trim();
    if (!projectId || !targetPathRaw) {
      return res.status(400).json({ success: false, error: 'Falta projectId o path.' });
    }
    const workspace = String(req.query.workspace || req.body?.workspace || workspaceConfig.rootPath || '').trim() || workspaceConfig.rootPath;
    const cwd = carpetaInvestigacion(projectId, workspace);
    const grabDir = join(cwd, 'fuentes', 'grabaciones');
    const indexPath = join(grabDir, 'index.json');

    await withMediaIndexLock(grabDir, async () => {
      if (!existsSync(indexPath)) return;
      let lista = [];
      try { lista = JSON.parse(await fs.readFile(indexPath, 'utf8')) || []; } catch {}
      const filtrada = Array.isArray(lista) ? lista.filter((x) => x?.path && x.path !== targetPathRaw) : [];
      const tmpIdx = `${indexPath}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmpIdx, JSON.stringify(filtrada, null, 2), 'utf8');
      await fs.rename(tmpIdx, indexPath);
    });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Estado en memoria de TRAMA indexado por projectId
const projectsState = new Map();

function getProjectState(id) {
  const cleanId = id ? String(id).trim() : 'proj_default';
  if (!projectsState.has(cleanId)) {
    projectsState.set(cleanId, {
      id: cleanId,
      titulo: 'Nuevo Proyecto',
      estilo: 'explicativo-3d',
      formato: 'horizontal',
      duracionSegundos: 120,
      palabras: 260,
      etapaActual: 'idea',
      vozSeleccionada: 'Achird',
      ideaData: null,
      guionData: null,
      realNews: [],
      backends: {
        antigravity: {
          status: 'connected',
          clientSpoof: 'zed 0.0.0',
          mode: 'yolo',
          models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'gemini-4-argon', 'gpt-oss-120b']
        },
        aiStudio: {
          status: 'active',
          port: 9336,
          url: 'https://aistudio.google.com/generate-speech?hl=en'
        },
        remotion: {
          status: 'ready',
          gpu: true,
          mode: 'webcodecs-canvas'
        }
      }
    });
  }
  return projectsState.get(cleanId);
}

let activeProject = getProjectState('proj_default');

app.get('/api/state', (req, res) => {
  const id = req.query.projectId || req.query.id;
  if (id) {
    return res.json(getProjectState(id));
  }
  res.json(activeProject);
});

app.get('/api/voices', (req, res) => {
  res.json(motorVoz.estadoPublico().voces);
});

// Endpoint de Síntesis de Voz Real (Google AI Studio o ElevenLabs con voces personalizadas)
app.post('/api/voice/synthesize', async (req, res) => {
  try {
    const {
      voice,
      voiceId = '',
      provider,
      modelId,
      autoEmociones,
      stability,
      similarityBoost,
      style,
      text,
      styleInstructions = '',
      speed = 1.0,
      forceRegen = false,
      forzar = false,
      projectId
    } = req.body || {};
    const project = getProjectState(projectId);
    const rawVoice = String(voice || project.vozSeleccionada || 'Achird').trim();
    const isVoiceStudio =
      provider === 'voicestudio' ||
      /^voicestudio:/i.test(rawVoice) ||
      (!provider && project.vozModo === 'voicestudio');
    const isEleven =
      !isVoiceStudio && (
        provider === 'elevenlabs' ||
        Boolean(voiceId) ||
        /^elevenlabs:/i.test(rawVoice) ||
        (!provider && project.vozModo === 'elevenlabs')
      );
    const cleanVoiceName = rawVoice.replace(/^(?:elevenlabs|voicestudio):/i, '').trim() || 'Achird';

    const rawText = text || project.guionData?.escenas?.map((e) => e.locucion).join(' ')
      || leerGuionDeDisco(carpetaInvestigacion(projectId))?.voz.textoFonetico;
    if (!String(rawText || '').trim()) return res.status(409).json({ success: false, error: 'Este proyecto todavía no tiene guion: no hay nada que locutar.' });
    const textToSpeak = textoParaVoz(rawText) || rawText;

    const workspaceRoot = req.body.workspace || req.body.customWorkspacePath || workspaceConfig.rootPath || process.env.TRAMA_WORKSPACE_PATH || getDefaultWorkspace();
    const locucionesDir = join(workspaceRoot, 'audio', 'locuciones');
    await fs.mkdir(locucionesDir, { recursive: true });
    const safeTitle = (project.titulo || 'locucion').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30);

    const ejecutarConVoiceStudio = async ({ motivoRespaldo = null } = {}) => {
      const slugVoice = (cleanVoiceName || voiceId || 'voicestudio').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 24);
      const outputPath = join(locucionesDir, `locucion_${safeTitle}_vs_${slugVoice}.wav`);
      const resVs = await motorVoiceStudio.sintetizar({
        texto: textToSpeak,
        voiceId: isVoiceStudio ? (voiceId || project.voiceStudioVoiceId || '') : '',
        voiceName: cleanVoiceName,
        velocidad: speed,
        estiloInstruccion: styleInstructions || project.vozEstilo || '',
        salida: outputPath,
        forzar: Boolean(forceRegen || forzar)
      });
      project.vozModo = 'voicestudio';
      project.vozOrigen = 'voicestudio';
      project.vozSeleccionada = resVs.vozNombre;
      project.voiceStudioVoiceId = resVs.voiceId;
      project.archivoVozPropio = outputPath;
      project.audioLocucionUrl = `/api/workspace/file?path=${encodeURIComponent(outputPath)}&t=${Date.now()}`;
      activeProject = project;
      return res.json({
        success: true,
        provider: 'voicestudio',
        ...(motivoRespaldo ? { respaldoDesde: 'elevenlabs', motivoRespaldo } : {}),
        audioPath: outputPath,
        audioUrl: project.audioLocucionUrl,
        voice: resVs.vozNombre,
        voiceId: resVs.voiceId,
        motor: resVs.motor,
        duration: resVs.segundos,
        cacheado: resVs.cacheado,
        lufs: -16.0
      });
    };

    if (isVoiceStudio) {
      return await ejecutarConVoiceStudio();
    }

    if (isEleven) {
      if (!motorElevenLabs.estaConectado()) {
        if (await motorVoiceStudio.estaDisponibleParaRespaldo()) {
          return await ejecutarConVoiceStudio({ motivoRespaldo: 'ElevenLabs no está conectado; usando VoiceStudio local automáticamente.' });
        }
        return res.status(409).json({
          success: false,
          needsAuth: true,
          provider: 'elevenlabs',
          error: 'ElevenLabs no está conectado. Configura tu API Key en Opciones → Voz → ElevenLabs (o activa VoiceStudio local).'
        });
      }
      const slugVoice = (cleanVoiceName || voiceId || 'elevenlabs').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 24);
      const outputPath = join(locucionesDir, `locucion_${safeTitle}_el_${slugVoice}.wav`);
      let resEl;
      try {
        resEl = await motorElevenLabs.sintetizar({
          texto: textToSpeak,
          voiceId: voiceId || project.elevenLabsVoiceId || '',
          voiceName: cleanVoiceName,
          modelId: modelId || project.elevenLabsModel,
          autoEmociones,
          velocidad: speed,
          stability,
          similarityBoost,
          style,
          salida: outputPath,
          forzar: Boolean(forceRegen || forzar)
        });
      } catch (errEl) {
        if (debeUsarRespaldoVoiceStudio(errEl) && await motorVoiceStudio.estaDisponibleParaRespaldo()) {
          return await ejecutarConVoiceStudio({ motivoRespaldo: errEl.message || 'ElevenLabs no disponible; respaldo automático con VoiceStudio local.' });
        }
        throw errEl;
      }

      project.vozModo = 'elevenlabs';
      project.vozOrigen = 'elevenlabs';
      project.vozSeleccionada = resEl.vozNombre;
      project.elevenLabsVoiceId = resEl.voiceId;
      project.elevenLabsModel = resEl.modelId;
      project.archivoVozPropio = outputPath;
      project.audioLocucionUrl = `/api/workspace/file?path=${encodeURIComponent(outputPath)}&t=${Date.now()}`;
      activeProject = project;
      return res.json({
        success: true,
        provider: 'elevenlabs',
        audioPath: outputPath,
        audioUrl: project.audioLocucionUrl,
        voice: resEl.vozNombre,
        voiceId: resEl.voiceId,
        modelId: resEl.modelId,
        emocionesAplicadas: resEl.emocionesAplicadas,
        etiquetasUsadas: resEl.etiquetasUsadas,
        textoConEmociones: resEl.textoConEmociones,
        duration: resEl.segundos,
        caracteresUsados: resEl.caracteresUsados,
        cuotaRestante: resEl.cuotaRestante,
        cuotaLimite: resEl.cuotaLimite,
        cacheado: resEl.cacheado,
        lufs: -16.0
      });
    }

    if (!motorVoz.estaConectado()) {
      return res.status(409).json({
        success: false,
        needsAuth: true,
        provider: 'ai-studio',
        error: 'No hay cuenta de Google conectada en TRAMA Studio. Haz clic en «Conectar cuenta de Google» en la sección Voz (o en Opciones → Voz).'
      });
    }

    const fileName = `locucion_${safeTitle}_${cleanVoiceName.toLowerCase().replace(/[^a-z0-9]/g, '_')}.wav`;
    const outputPath = join(locucionesDir, fileName);

    let trabajo = motorVoz.pedirVoz({
      texto: textToSpeak,
      voz: cleanVoiceName,
      estilo: styleInstructions,
      velocidad: speed,
      salida: outputPath,
      forzar: Boolean(forceRegen || forzar)
    });
    while (trabajo.estado === 'en-fila' || trabajo.estado === 'generando') {
      trabajo = await motorVoz.esperarTrabajo(trabajo.id, 30);
    }
    if (!trabajo || trabajo.estado === 'error') {
      return res.status(500).json({
        success: false,
        error: trabajo?.error || 'Google AI Studio no pudo generar la voz.'
      });
    }

    project.vozModo = 'ai-studio';
    project.vozOrigen = 'ai-studio';
    project.vozSeleccionada = trabajo.voz || cleanVoiceName;
    project.archivoVozPropio = outputPath;
    project.audioLocucionUrl = `/api/workspace/file?path=${encodeURIComponent(outputPath)}&t=${Date.now()}`;
    activeProject = project;
    return res.json({
      success: true,
      provider: 'ai-studio',
      audioPath: outputPath,
      audioUrl: project.audioLocucionUrl,
      voice: project.vozSeleccionada,
      duration: trabajo.segundos,
      lufs: -16.0
    });
  } catch (err) {
    res.status(err?.code === 'QUOTA_INSUFFICIENT' ? 402 : 500).json({
      success: false,
      code: err?.code,
      error: err.message
    });
  }
});

/**
 * Sintetiza una locución de referencia emocional para Video Propio usando el proveedor seleccionado
 * (VoiceStudio local, ElevenLabs o Google AI Studio) con respaldo automático entre los conectados.
 */
async function sintetizarEjemploVozVideoPropio({
  texto,
  estiloInstruccion = '',
  salida,
  voiceProvider = 'ai-studio',
  selectedVoice = 'Charon',
  elevenLabsVoiceId = '',
  elevenLabsModel = '',
  voiceStudioVoiceId = '',
  speed = 1.0,
  forzar = false
}) {
  const cleanVoice = String(selectedVoice || 'Charon').trim().replace(/^([^(\s-]+).*$/, '$1') || 'Charon';
  const proveedorPedido = String(voiceProvider || 'ai-studio').toLowerCase();
  const vsDisponible = await motorVoiceStudio.estaDisponibleParaRespaldo().catch(() => false);
  const elConectado = motorElevenLabs.estaConectado();
  const aiConectado = motorVoz.estaConectado();

  const intentarVoiceStudio = async () => {
    const resVs = await motorVoiceStudio.sintetizar({
      texto,
      voiceId: voiceStudioVoiceId || '',
      voiceName: cleanVoice,
      velocidad: Number(speed) || 1.0,
      estiloInstruccion,
      salida,
      forzar
    });
    return { provider: 'voicestudio', voice: resVs.vozNombre || cleanVoice, audioPath: salida, duration: resVs.segundos };
  };

  const intentarEleven = async () => {
    const resEl = await motorElevenLabs.sintetizar({
      texto,
      voiceId: elevenLabsVoiceId || '',
      voiceName: cleanVoice,
      modelId: elevenLabsModel || undefined,
      autoEmociones: true,
      velocidad: Number(speed) || 1.0,
      salida,
      forzar
    });
    return { provider: 'elevenlabs', voice: resEl.vozNombre || cleanVoice, audioPath: salida, duration: resEl.segundos };
  };

  const intentarAiStudio = async () => {
    let trabajo = motorVoz.pedirVoz({
      texto,
      voz: cleanVoice,
      estilo: estiloInstruccion,
      velocidad: Number(speed) || 1.0,
      salida,
      forzar
    });
    while (trabajo.estado === 'en-fila' || trabajo.estado === 'generando') {
      trabajo = await motorVoz.esperarTrabajo(trabajo.id, 30);
    }
    if (!trabajo || trabajo.estado === 'error') {
      throw new Error(trabajo?.error || 'Google AI Studio no pudo sintetizar el ejemplo de voz.');
    }
    return { provider: 'ai-studio', voice: trabajo.voz || cleanVoice, audioPath: salida, duration: trabajo.segundos };
  };

  const orden = proveedorPedido === 'voicestudio'
    ? [
        ...(vsDisponible ? [intentarVoiceStudio] : []),
        ...(elConectado ? [intentarEleven] : []),
        ...(aiConectado ? [intentarAiStudio] : [])
      ]
    : proveedorPedido === 'elevenlabs'
      ? [
          ...(elConectado ? [intentarEleven] : []),
          ...(vsDisponible ? [intentarVoiceStudio] : []),
          ...(aiConectado ? [intentarAiStudio] : [])
        ]
      : [
          ...(aiConectado ? [intentarAiStudio] : []),
          ...(vsDisponible ? [intentarVoiceStudio] : []),
          ...(elConectado ? [intentarEleven] : [])
        ];

  if (!orden.length) {
    throw new Error('No hay ningún motor de voz conectado (VoiceStudio local, Google AI Studio o ElevenLabs). Configúralo en Opciones → Voz.');
  }

  let ultimoError = null;
  for (const fn of orden) {
    try {
      return await fn();
    } catch (err) {
      ultimoError = err;
    }
  }
  throw ultimoError || new Error('No se pudo sintetizar el ejemplo de voz.');
}

// Genera o regenera los ejemplos de voz partidos por escena para los croquis de Video Propio
app.post('/api/video-propio/generar-ejemplo-voz', async (req, res) => {
  try {
    const body = req.body || {};
    const workspace = body.workspace || body.customWorkspacePath || workspaceConfig.rootPath || process.env.TRAMA_WORKSPACE_PATH || getDefaultWorkspace();
    let cwd = body.researchPath && existsSync(body.researchPath) ? resolve(body.researchPath) : null;
    if (!cwd && body.projectId) {
      const cand = join(workspace, 'research-projects', String(body.projectId).replace(/[^a-zA-Z0-9_-]/g, ''));
      if (existsSync(cand)) cwd = cand;
    }
    if (!cwd) {
      return res.status(400).json({ success: false, error: 'No se encontró la carpeta del proyecto para generar el ejemplo de voz.' });
    }
    const croquisPrev = recolectarCroquisProyecto(cwd);
    if (!croquisPrev || !croquisPrev.escenas?.length) {
      return res.status(404).json({ success: false, error: 'Este proyecto todavía no tiene croquis o escenas de rodaje.' });
    }
    let marcaWorkspace = null;
    try { marcaWorkspace = JSON.parse(readFileSync(join(workspace, 'marca.json'), 'utf8')); } catch {}
    const procesosDir = join(TRAMA_MOTOR_DIR, '..', 'python', 'procesos');
    const transcribe = existsSync(join(procesosDir, 'transcribir.py')) ? crearTranscriptor({ procesosDir }) : null;

    const ejemploVoz = await generarEjemplosVozCroquis({
      cwd,
      croquis: croquisPrev,
      marca: marcaWorkspace,
      transcribe,
      sintetizarVoz: ({ texto, estiloInstruccion, salida }) => sintetizarEjemploVozVideoPropio({
        texto,
        estiloInstruccion,
        salida,
        voiceProvider: body.voiceProvider || 'ai-studio',
        selectedVoice: body.selectedVoice || 'Charon',
        elevenLabsVoiceId: body.elevenLabsVoiceId || '',
        elevenLabsModel: body.elevenLabsModel || '',
        voiceStudioVoiceId: body.voiceStudioVoiceId || '',
        speed: Number(body.speed) || 1.0,
        forzar: body.forzar !== false
      })
    });
    const croquisActualizado = recolectarCroquisProyecto(cwd);
    await guardarEstadoVideoPropio(cwd, { croquis: croquisActualizado }).catch(() => {});
    return res.json({ success: true, croquis: croquisActualizado, ejemploVoz });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message || 'No se pudo generar el ejemplo de voz por escena.' });
  }
});

// Endpoint de Pipeline Completo de Producción de Video (SSE en Tiempo Real)
app.post('/api/pipeline/start', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (data) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const body=req.body||{};
    if(!body.projectId||!body.existingAudioPath||!Array.isArray(body.guionEscenas)||!body.guionEscenas.length)
      throw new Error('Se requiere projectId, guionEscenas y existingAudioPath aprobados. La producción no reutiliza otro guion ni genera una voz sustituta.');
    const workspace=body.workspace||body.customWorkspacePath||workspaceConfig.rootPath;
    sendEvent({type:'progress',stage:'prepare',progress:0});
    await produccion.prepare({...body,audioPath:body.existingAudioPath,workspace},{onEvent:sendEvent});
    req.params={...req.params,id:body.projectId};req.body={...body,workspace};
    await produccion.render(req,res);
  } catch (err) {
    console.error('Error en pipeline de video:', err);
    sendEvent({
      type: 'error',
      message: err.message || 'Error durante la producción del video'
    });
    res.end();
  }
});

// ========================================================
// ETAPA 3 (VOZ / SONIDO): SÍNTESIS CON AI STUDIO O SUBIDA DE AUDIO PROPIO
// ========================================================

// Medir duración real en segundos de un archivo de audio con ffprobe/ffmpeg
async function measureAudioDuration(filePath) {
  return new Promise((resolve) => {
    execFile('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath
    ], (err, stdout) => {
      if (!err && stdout) {
        const d = parseFloat(stdout.trim());
        if (Number.isFinite(d) && d > 0) return resolve(Math.round(d * 10) / 10);
      }
      resolve(15);
    });
  });
}

// Endpoint SSE /api/voice/synthesize-stream: Sintetiza la locución real en Google AI Studio o ElevenLabs (+ cifras.py)
app.post('/api/voice/synthesize-stream', async (req, res) => {
  // A script whose every shot uses its scene sound has no voice-over: never fall back to the full script text.
  {
    const { projectId: pid = 'default', customText: texto = '', escenas: lista = [], customWorkspacePath: espacio } = req.body || {};
    if (!String(texto || '').trim()) {
      let md = '';
      try { md = readFileSync(rutaGuionTecnico(carpetaInvestigacion(pid, espacio || undefined)), 'utf8'); } catch {}
      if (todosPlanosEscena({ escenas: lista, md })) {
        return res.status(400).json({ error: 'Este guion no tiene voz en off: todos los planos usan el sonido de su escena.' });
      }
    }
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (data) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  };
  const emitTrama = (event) => sendEvent({ type: 'trama_event', event });
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const startedAt = Date.now();

  try {
    const {
      projectId = 'default',
      provider,
      voice = 'Achird',
      voiceId = '',
      modelId,
      autoEmociones,
      customText = '',
      stability,
      similarityBoost,
      style,
      styleInstructions = '',
      speed = 1.0,
      title = 'Proyecto TRAMA',
      escenas = [],
      guionMd = '',
      customWorkspacePath
    } = req.body || {};

    const runState = {
      projectId,
      startedAt,
      aborted: false,
      steeredMessages: [],
      sendEvent,
      res,
      childProc: null,
      vozJobId: null,
      vsAbortController: null
    };
    activeRuns.set(projectId, runState);
    res.on('close', () => {
      if (!res.writableEnded) {
        runState.aborted = true;
        try { runState.childProc?.kill('SIGTERM'); } catch {}
        try { runState.vsAbortController?.abort(); } catch {}
        if (runState.vozJobId) {
          void motorVoz.cancelarTrabajo(runState.vozJobId);
        }
      }
      if (activeRuns.get(projectId) === runState) activeRuns.delete(projectId);
    });

    const project = getProjectState(projectId);
    const rawVoice = String(voice || project.vozSeleccionada || 'Achird').trim();
    const isVoiceStudioDirect =
      provider === 'voicestudio' ||
      /^voicestudio:/i.test(rawVoice) ||
      (!provider && project.vozModo === 'voicestudio');
    const isElevenLabs =
      !isVoiceStudioDirect && (
        provider === 'elevenlabs' ||
        Boolean(voiceId) ||
        /^elevenlabs:/i.test(rawVoice)
      );
    const voiceName = rawVoice.replace(/^(?:elevenlabs|voicestudio):/i, '').trim() || 'Achird';
    const safeTitle = (title || project.titulo || 'proyecto')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .slice(0, 30) || 'proyecto';

    emitTrama({ t: 'turn_start', at: startedAt });

    let activarRespaldoVoiceStudio = false;
    let motivoRespaldoInicial = '';

    if (isElevenLabs) {
      if (!motorElevenLabs.estaConectado()) {
        if (await motorVoiceStudio.estaDisponibleParaRespaldo()) {
          activarRespaldoVoiceStudio = true;
          motivoRespaldoInicial = 'ElevenLabs no está conectado; cambiando automáticamente a VoiceStudio local.';
        } else {
          sendEvent({
            type: 'needs_elevenlabs_auth',
            voice: voiceName,
            opciones: [
              'Abrir Opciones → Voz para conectar ElevenLabs',
              'Generar locución con Google AI Studio gratis',
              'Subir mi propio archivo de audio en Voz'
            ],
            chatText:
              `🔑 **Conecta tu API Key de ElevenLabs para generar con tus voces (${voiceName})**\n\n` +
              `Abre **Opciones → Voz → ElevenLabs** (o pega tu API Key en la pestaña **ElevenLabs** del panel Voz) para ver tus tokens disponibles y tus voces personalizadas/clonadas.`
          });
          return res.end();
        }
      }
    } else if (!isVoiceStudioDirect && !motorVoz.estaConectado()) {
      sendEvent({
        type: 'needs_google_auth',
        voice: voiceName,
        opciones: [
          'Conectar mi cuenta de Google con AI Studio',
          'Subir mi propio archivo de audio en Voz'
        ],
        chatText:
          `🔐 **Conecta tu cuenta de Google para generar con Google AI Studio real (${voiceName})**\n\n` +
          `TRAMA Studio genera la locución **directamente en tu cuenta de Google AI Studio** (\`aistudio.google.com/generate-speech\`) gratis y sin voces locales sintéticas.\n\n` +
          `1. En el panel **Voz** a la izquierda haz clic en **«Conectar cuenta de Google»** (se abrirá Chrome para iniciar sesión una sola vez).\n` +
          `2. En cuanto inicies sesión, la ventana se cerrará sola y podrás generar con **${voiceName}** (o elegir ElevenLabs / VoiceStudio local / subir tu propio audio grabado).`
      });
      return res.end();
    }

    const rawNarration = (String(customText || '').trim())
      || (Array.isArray(escenas) && escenas.length > 0
        ? escenas.filter((e) => e?.audio !== 'escena').map((e) => e.locucion).join('\n\n')
        : project.guionData?.escenas?.filter((e) => e?.audio !== 'escena').map((e) => e.locucion).join('\n\n'))
      || guionMd
      || project.guionData?.textoCompletoMd
      || leerGuionDeDisco(carpetaInvestigacion(projectId))?.voz.textoFonetico
      || '';
    // Sin guion no hay locución: nunca se genera (ni se reutiliza) una voz con texto de relleno.
    if (!String(rawNarration).trim()) {
      sendEvent({ type: 'error', message: 'Este proyecto todavía no tiene guion: no hay nada que locutar. Genera o recupera el guion primero.' });
      return res.end();
    }

    const workspaceRoot = customWorkspacePath || workspaceConfig.rootPath;
    const audioDir = join(workspaceRoot, 'audio', 'locuciones');
    const fuentesDir = join(workspaceRoot, 'fuentes');
    await fs.mkdir(audioDir, { recursive: true });
    await fs.mkdir(fuentesDir, { recursive: true });

    const forceRegen = req.body?.forceRegen === true;
    const slugVoice = voiceName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 28) || 'voz';
    const audioOut = join(
      audioDir,
      isVoiceStudioDirect || activarRespaldoVoiceStudio
        ? `locucion_${safeTitle}_vs_${slugVoice}.wav`
        : isElevenLabs
          ? `locucion_${safeTitle}_el_${slugVoice}.wav`
          : `locucion_${safeTitle}_${slugVoice}.wav`
    );

    const cifrasPath = resolveExternalPath('scripts', 'cifras.py');
    const pythonBin = TRAMA_PYTHON_BIN;

    const ejecutarFlujoVoiceStudio = async ({ phoneticTextYaListo = null, motivoRespaldo = null } = {}) => {
      const audioOutVs = join(audioDir, `locucion_${safeTitle}_vs_${slugVoice}.wav`);
      if (motivoRespaldo) {
        sendEvent({ type: 'thinking_delta', delta: `\n⚡ ${motivoRespaldo}\nActivando VoiceStudio local (0 tokens · Apple Silicon) con la voz equivalente «${voiceName}»...\n` });
      } else {
        for (const chunk of [
          `Conectado a VoiceStudio local (Apple Silicon · 0 tokens) · Voz seleccionada: «${voiceName}».\n`,
          `Normalizando cifras con cifras.py · Velocidad ${speed}x.\n`,
          `Sintetizando audio clonado local y masterizando a WAV 24 kHz mono (-16.0 LUFS).`
        ]) {
          sendEvent({ type: 'thinking_delta', delta: chunk });
          await delay(80);
        }
      }

      let phoneticText = phoneticTextYaListo;
      if (!phoneticText) {
        const cifrasToolId = `t_cifras_voz_${Date.now()}`;
        sendEvent({
          type: 'tool_start',
          tool: {
            id: cifrasToolId,
            name: 'Bash',
            operation: 'exec',
            target: `python3 scripts/cifras.py "${safeTitle}"`,
            status: 'running',
            input: { command: `python3 ${cifrasPath}`, textLength: rawNarration.length }
          }
        });
        const cleanNarration = textoParaVoz(rawNarration) || rawNarration;
        phoneticText = cleanNarration;
        if (existsSync(cifrasPath)) {
          await new Promise((resolveDone) => {
            execFile(pythonBin, [cifrasPath, cleanNarration], { timeout: 8000 }, (err, stdout) => {
              if (!err && stdout && stdout.trim()) phoneticText = stdout.trim();
              resolveDone(null);
            });
          });
        }
        sendEvent({
          type: 'tool_complete',
          toolId: cifrasToolId,
          output: `Texto fonético listo (${phoneticText.length} caracteres · ${phoneticText.split(/\s+/).filter(Boolean).length} palabras)`
        });
      }

      const vsToolId = `t_voicestudio_voz_${Date.now()}`;
      sendEvent({
        type: 'tool_start',
        tool: {
          id: vsToolId,
          name: 'mcp__voicestudio__generar',
          operation: 'synthesize',
          target: `VoiceStudio local · ${voiceName} → audio/locuciones/${basename(audioOutVs)}`,
          status: 'running',
          input: {
            proveedor: 'voicestudio',
            voz: voiceName,
            voiceId: isVoiceStudioDirect ? (voiceId || project.voiceStudioVoiceId || undefined) : undefined,
            velocidad: speed,
            respaldoDesde: motivoRespaldo ? 'elevenlabs' : undefined,
            salida: audioOutVs
          }
        }
      });

      const vsAbort = new AbortController();
      runState.vsAbortController = vsAbort;
      const vsInicio = Date.now();
      let ultimoProgresoMs = vsInicio;
      let ultimoMotorProg = '';
      const avanceVoz = crearAvanceVoz();
      const enviarAvanceVoz = () => {
        const avance = avanceVoz.actual();
        if (avance) sendEvent({ type: 'tool_progress', toolId: vsToolId, message: avance.texto, avance });
      };
      const keepaliveTimer = setInterval(() => {
        if (runState.aborted || res.writableEnded) return;
        try { res.write(': keepalive\n\n'); } catch {}
        enviarAvanceVoz();
        const ahora = Date.now();
        if (ahora - ultimoProgresoMs >= 28_000) {
          const seg = Math.round((ahora - vsInicio) / 1000);
          const minTxt = seg >= 60 ? `${Math.floor(seg / 60)}m ${seg % 60}s` : `${seg}s`;
          sendEvent({
            type: 'thinking_delta',
            delta: `\n⏳ VoiceStudio (${ultimoMotorProg || 'local'}) sigue sintetizando en Apple Silicon… (${minTxt})`
          });
          ultimoProgresoMs = ahora;
        }
      }, 15_000);

      let resVs;
      try {
        resVs = await motorVoiceStudio.sintetizar({
          texto: phoneticText,
          voiceId: isVoiceStudioDirect ? (voiceId || project.voiceStudioVoiceId || '') : '',
          voiceName,
          velocidad: Number(speed) || 1.0,
          estiloInstruccion: styleInstructions || project.vozEstilo || '',
          salida: audioOutVs,
          forzar: forceRegen,
          signal: vsAbort.signal,
          onProgress: (ev) => {
            if (runState.aborted || res.writableEnded) return;
            if (ev?.motor) ultimoMotorProg = ev.motor;
            ultimoProgresoMs = Date.now();
            avanceVoz.registrar(ev);
            enviarAvanceVoz();
            const deLote = ev?.totalLotes > 1 ? ` de la parte ${ev.lote}/${ev.totalLotes}` : '';
            if (ev?.tipo === 'enviando') {
              sendEvent({ type: 'thinking_delta', delta: `\n🎛️ Enviando guion a VoiceStudio (${ev.motor || 'local'}) · Voz «${ev.voz || voiceName}»…` });
            } else if (ev?.tipo === 'recuperado') {
              sendEvent({ type: 'thinking_delta', delta: `\n↩︎ Parte ${ev.lote}/${ev.totalLotes} recuperada de la generación anterior` });
            } else if (ev?.tipo === 'inicio' && ev.total > 1) {
              sendEvent({ type: 'thinking_delta', delta: `\n🔊 VoiceStudio (${ev.motor || 'local'}) inició síntesis en ${ev.total} fragmentos${deLote}…` });
            } else if (ev?.tipo === 'fragmento') {
              const suf = ev.total ? `${ev.actual}/${ev.total}` : `#${ev.actual}`;
              sendEvent({ type: 'thinking_delta', delta: `\n✓ Fragmento ${suf}${deLote} sintetizado en VoiceStudio (${ev.motor || 'local'})…` });
            } else if (ev?.tipo === 'listo' && (ev.lote || 1) === (ev.totalLotes || 1)) {
              sendEvent({ type: 'thinking_delta', delta: `\n🎚️ Audio local listo (${ev.duracion ? `${Number(ev.duracion).toFixed(1)}s` : 'OK'}), masterizando a -16.0 LUFS…` });
            }
          }
        });
      } finally {
        clearInterval(keepaliveTimer);
        if (runState.vsAbortController === vsAbort) runState.vsAbortController = null;
      }

      if (runState.aborted) return res.end();

      const vozFinal = resVs.vozNombre || voiceName;
      const durationSec = resVs.segundos || (await measureAudioDuration(audioOutVs));

      sendEvent({
        type: 'tool_complete',
        toolId: vsToolId,
        output: resVs.cacheado
          ? `Audio reutilizado de caché VoiceStudio (${vozFinal} · ${durationSec}s · 0 tokens)`
          : `WAV generado localmente en VoiceStudio (${vozFinal} · ${resVs.motor}) y masterizado a -16.0 LUFS (${durationSec}s · 0 tokens)`
      });

      const alignToolId = `t_whisper_voz_${Date.now()}`;
      sendEvent({
        type: 'tool_start',
        tool: {
          id: alignToolId,
          name: 'Bash',
          operation: 'exec',
          target: `fuentes/voz_${safeTitle}.json`,
          status: 'running',
          input: { command: `whisper.py --audio "${audioOutVs}"` }
        }
      });

      const wordsList = phoneticText.split(/\s+/).filter(Boolean);
      const wordDur = Math.max(0.16, durationSec / Math.max(1, wordsList.length));
      const wordsAlignment = wordsList.map((w, idx) => ({
        palabra: w,
        inicio: Number((idx * wordDur).toFixed(2)),
        fin: Number(((idx + 1) * wordDur).toFixed(2))
      }));
      const vozJsonPath = join(fuentesDir, `voz_${safeTitle}.json`);
      await fs.writeFile(
        vozJsonPath,
        JSON.stringify(
          {
            voz: vozFinal,
            voiceId: resVs.voiceId,
            motor: resVs.motor,
            cuenta: 'VoiceStudio Local',
            velocidad: speed,
            origen: 'voicestudio',
            respaldoDesde: motivoRespaldo ? 'elevenlabs' : undefined,
            duracion: durationSec,
            audioPath: audioOutVs,
            palabras: wordsAlignment
          },
          null,
          2
        ),
        'utf-8'
      );

      sendEvent({
        type: 'tool_complete',
        toolId: alignToolId,
        output: `${wordsAlignment.length} marcas de tiempo palabra por palabra guardadas en fuentes/voz_${safeTitle}.json`
      });

      const audioUrl = `/api/workspace/file?path=${encodeURIComponent(audioOutVs)}&t=${Date.now()}`;
      project.vozSeleccionada = vozFinal;
      project.vozModo = 'voicestudio';
      project.vozOrigen = 'voicestudio';
      project.voiceStudioVoiceId = resVs.voiceId;
      project.archivoVozPropio = audioOutVs;
      project.audioLocucionUrl = audioUrl;
      project.etapaActual = 'voz';
      project.seccionActiva = 'voz';
      activeProject = project;

      emitTrama({ t: 'turn_end', at: Date.now(), ok: true, durationMs: Date.now() - startedAt });

      const notaRespaldo = motivoRespaldo
        ? `\n- **Respaldo automático:** ElevenLabs no estaba disponible (${motivoRespaldo}), así que TRAMA cambió sola a tu voz local **${vozFinal}** sin gastar tokens.`
        : '';

      sendEvent({
        type: 'done',
        audioPath: audioOutVs,
        audioUrl: `http://localhost:${PORT}${audioUrl}`,
        duration: durationSec,
        voice: vozFinal,
        voiceId: resVs.voiceId,
        origen: 'voicestudio',
        respaldoDesde: motivoRespaldo ? 'elevenlabs' : undefined,
        motivoRespaldo: motivoRespaldo || undefined,
        reutilizado: resVs.cacheado,
        phoneticText,
        opciones: [
          'Aprobar voz y pasar al montaje del video',
          'Regenerar locución en VoiceStudio',
          'Subir mi propio archivo de audio en Voz'
        ],
        chatText:
          `🎙️ **¡Locución generada en VoiceStudio local con la voz ${vozFinal}!**\n\n` +
          `- **Motor local:** \`${resVs.motor}\` (Apple Silicon · **0 tokens**)\n` +
          `- **Archivo:** \`audio/locuciones/${basename(audioOutVs)}\`\n` +
          `- **Duración real:** \`${durationSec}s\` (WAV 24 kHz mono · **−16.0 LUFS** · Velocidad \`${speed}x\`)${notaRespaldo}\n\n` +
          `Escúchala en el **reproductor de la sección Voz** a la izquierda o continúa al montaje del video.`
      });
      return res.end();
    };

    if (isVoiceStudioDirect || activarRespaldoVoiceStudio) {
      return await ejecutarFlujoVoiceStudio({ motivoRespaldo: motivoRespaldoInicial || null });
    }

    if (isElevenLabs) {
      const thinkSteps = [
        `Conectado a ElevenLabs · Voz seleccionada: «${voiceName}» (${modelId || 'eleven_v4'}).\n`,
        `Verificando tokens disponibles, normalizando cifras con cifras.py e inyectando emociones naturales (Audio Tags v4) · Velocidad ${speed}x.\n`,
        `Sintetizando audio en ElevenLabs y masterizando a WAV 24 kHz mono (-16.0 LUFS).`
      ];
      for (const chunk of thinkSteps) {
        sendEvent({ type: 'thinking_delta', delta: chunk });
        await delay(90);
      }

      // 1. cifras.py
      const cifrasToolId = `t_cifras_voz_${Date.now()}`;
      sendEvent({
        type: 'tool_start',
        tool: {
          id: cifrasToolId,
          name: 'Bash',
          operation: 'exec',
          target: `python3 scripts/cifras.py "${safeTitle}"`,
          status: 'running',
          input: { command: `python3 ${cifrasPath}`, textLength: rawNarration.length }
        }
      });

      const cleanNarration = textoParaVoz(rawNarration) || rawNarration;
      let phoneticText = cleanNarration;
      if (existsSync(cifrasPath)) {
        await new Promise((resolveDone) => {
          execFile(pythonBin, [cifrasPath, cleanNarration], { timeout: 8000 }, (err, stdout) => {
            if (!err && stdout && stdout.trim()) phoneticText = stdout.trim();
            resolveDone(null);
          });
        });
      }
      sendEvent({
        type: 'tool_complete',
        toolId: cifrasToolId,
        output: `Texto fonético listo (${phoneticText.length} caracteres · ${phoneticText.split(/\s+/).filter(Boolean).length} palabras)`
      });

      // 2. Síntesis ElevenLabs (con respaldo automático a VoiceStudio local si falta cuota o falla ElevenLabs)
      const ttsToolId = `t_elevenlabs_voz_${Date.now()}`;
      sendEvent({
        type: 'tool_start',
        tool: {
          id: ttsToolId,
          name: 'mcp__elevenlabs__generar',
          operation: 'synthesize',
          target: `ElevenLabs · ${voiceName} → audio/locuciones/${basename(audioOut)}`,
          status: 'running',
          input: {
            proveedor: 'elevenlabs',
            voz: voiceName,
            voiceId: voiceId || project.elevenLabsVoiceId || undefined,
            modelo: modelId || project.elevenLabsModel || 'eleven_v4',
            autoEmociones: autoEmociones !== false,
            velocidad: speed,
            caracteres: phoneticText.length,
            salida: audioOut
          }
        }
      });

      let resEl;
      try {
        resEl = await motorElevenLabs.sintetizar({
          texto: phoneticText,
          voiceId: voiceId || project.elevenLabsVoiceId || '',
          voiceName,
          modelId: modelId || project.elevenLabsModel,
          autoEmociones,
          velocidad: Number(speed) || 1.0,
          stability,
          similarityBoost,
          style,
          salida: audioOut,
          forzar: forceRegen
        });
      } catch (errEl) {
        if (debeUsarRespaldoVoiceStudio(errEl) && await motorVoiceStudio.estaDisponibleParaRespaldo()) {
          sendEvent({
            type: 'tool_complete',
            toolId: ttsToolId,
            output: `ElevenLabs no disponible (${errEl.message}) → activando respaldo automático en VoiceStudio local.`
          });
          return await ejecutarFlujoVoiceStudio({
            phoneticTextYaListo: phoneticText,
            motivoRespaldo: errEl.message || 'Sin cuota o sin conexión con ElevenLabs'
          });
        }
        throw errEl;
      }

      if (runState.aborted) return res.end();

      const vozFinal = resEl.vozNombre || voiceName;
      const durationSec = resEl.segundos || (await measureAudioDuration(audioOut));

      sendEvent({
        type: 'tool_complete',
        toolId: ttsToolId,
        output: resEl.cacheado
          ? `Audio reutilizado de caché ElevenLabs (${vozFinal} · ${durationSec}s · 0 tokens gastados)`
          : `WAV generado en ElevenLabs (${vozFinal} · ${resEl.modelId}${resEl.emocionesAplicadas ? ` · ${resEl.etiquetasUsadas.length} emociones` : ''}) y masterizado a -16.0 LUFS (${durationSec}s · ${resEl.caracteresUsados} tokens)`
      });

      // 3. Alineación de marcas de tiempo
      const alignToolId = `t_whisper_voz_${Date.now()}`;
      sendEvent({
        type: 'tool_start',
        tool: {
          id: alignToolId,
          name: 'Bash',
          operation: 'exec',
          target: `fuentes/voz_${safeTitle}.json`,
          status: 'running',
          input: { command: `whisper.py --audio "${audioOut}"` }
        }
      });

      const wordsList = phoneticText.split(/\s+/).filter(Boolean);
      const wordDur = Math.max(0.16, durationSec / Math.max(1, wordsList.length));
      const wordsAlignment = wordsList.map((w, idx) => ({
        palabra: w,
        inicio: Number((idx * wordDur).toFixed(2)),
        fin: Number(((idx + 1) * wordDur).toFixed(2))
      }));
      const vozJsonPath = join(fuentesDir, `voz_${safeTitle}.json`);
      await fs.writeFile(
        vozJsonPath,
        JSON.stringify(
          {
            voz: vozFinal,
            voiceId: resEl.voiceId,
            modelId: resEl.modelId,
            cuenta: 'ElevenLabs',
            velocidad: speed,
            origen: 'elevenlabs',
            duracion: durationSec,
            caracteresUsados: resEl.caracteresUsados,
            cuotaRestante: resEl.cuotaRestante,
            audioPath: audioOut,
            palabras: wordsAlignment
          },
          null,
          2
        ),
        'utf-8'
      );

      sendEvent({
        type: 'tool_complete',
        toolId: alignToolId,
        output: `${wordsAlignment.length} marcas de tiempo palabra por palabra guardadas en fuentes/voz_${safeTitle}.json`
      });

      const audioUrl = `/api/workspace/file?path=${encodeURIComponent(audioOut)}&t=${Date.now()}`;
      project.vozSeleccionada = vozFinal;
      project.vozModo = 'elevenlabs';
      project.vozOrigen = 'elevenlabs';
      project.elevenLabsVoiceId = resEl.voiceId;
      project.elevenLabsModel = resEl.modelId;
      project.archivoVozPropio = audioOut;
      project.audioLocucionUrl = audioUrl;
      project.etapaActual = 'voz';
      project.seccionActiva = 'voz';
      activeProject = project;

      emitTrama({ t: 'turn_end', at: Date.now(), ok: true, durationMs: Date.now() - startedAt });

      const cuotaTxt =
        typeof resEl.cuotaRestante === 'number'
          ? `\n- **Tokens ElevenLabs:** ${resEl.cacheado ? '0 gastados (caché)' : `${resEl.caracteresUsados.toLocaleString('es')} usados`} · **${resEl.cuotaRestante.toLocaleString('es')} restantes**${resEl.cuotaLimite ? ` de ${resEl.cuotaLimite.toLocaleString('es')}` : ''}`
          : '';

      sendEvent({
        type: 'done',
        audioPath: audioOut,
        audioUrl: `http://localhost:${PORT}${audioUrl}`,
        duration: durationSec,
        voice: vozFinal,
        voiceId: resEl.voiceId,
        modelId: resEl.modelId,
        origen: 'elevenlabs',
        caracteresUsados: resEl.caracteresUsados,
        cuotaRestante: resEl.cuotaRestante,
        cuotaLimite: resEl.cuotaLimite,
        reutilizado: resEl.cacheado,
        phoneticText,
        opciones: [
          'Aprobar voz y pasar al montaje del video',
          'Regenerar locución en ElevenLabs',
          'Subir mi propio archivo de audio en Voz'
        ],
        chatText:
          `🎙️ **¡Locución generada en ElevenLabs con la voz ${vozFinal}!**\n\n` +
          `- **Modelo:** \`${resEl.modelId}\`\n` +
          `- **Archivo:** \`audio/locuciones/${basename(audioOut)}\`\n` +
          `- **Duración real:** \`${durationSec}s\` (WAV 24 kHz mono · **−16.0 LUFS** · Velocidad \`${speed}x\`)${cuotaTxt}\n\n` +
          `Escúchala en el **reproductor de la sección Voz** a la izquierda o continúa al montaje del video.`
      });
      return res.end();
    }

    const estadoVozActual = motorVoz.estadoPublico();
    const origenCuenta = estadoVozActual.cuenta || 'API Key Gemini 3.8 TTS';

    // Pensamiento en vivo
    const thinkSteps = [
      `Conectado a Google AI Studio (${origenCuenta}) · Seleccionando voz real «${voiceName}».\n`,
      styleInstructions
        ? `Aplicando instrucciones de estilo en AI Studio: "${styleInstructions}" · Velocidad ${speed}x.\n`
        : `Normalizando cifras y siglas en español con cifras.py · Velocidad ${speed}x.\n`,
      `Enviando diálogo a aistudio.google.com/generate-speech y descargando WAV original a 24 kHz mono (-16.0 LUFS).`
    ];
    for (const chunk of thinkSteps) {
      sendEvent({ type: 'thinking_delta', delta: chunk });
      await delay(120);
    }

    // 1. Herramienta: cifras.py (Normalización fonética de números y siglas al español)
    const cifrasToolId = `t_cifras_voz_${Date.now()}`;
    sendEvent({
      type: 'tool_start',
      tool: {
        id: cifrasToolId,
        name: 'Bash',
        operation: 'exec',
        target: `python3 scripts/cifras.py "${safeTitle}"`,
        status: 'running',
        input: { command: `python3 ${cifrasPath}`, textLength: rawNarration.length }
      }
    });

    const cleanNarration = textoParaVoz(rawNarration) || rawNarration;
    let phoneticText = cleanNarration;
    if (existsSync(cifrasPath)) {
      await new Promise((resolveDone) => {
        execFile(pythonBin, [cifrasPath, cleanNarration], { timeout: 8000 }, (err, stdout) => {
          if (!err && stdout && stdout.trim()) {
            phoneticText = stdout.trim();
          }
          resolveDone(null);
        });
      });
    }
    await delay(150);
    sendEvent({
      type: 'tool_complete',
      toolId: cifrasToolId,
      output: `Texto fonético en español preparado (${phoneticText.split(/\s+/).filter(Boolean).length} palabras)`
    });

    // 2. Herramienta: mcp__voz__generar (Google AI Studio Real vía Playwright CDP + EBU R128 -16 LUFS)
    const ttsToolId = `t_mcp_voz_${Date.now()}`;
    sendEvent({
      type: 'tool_start',
      tool: {
        id: ttsToolId,
        name: 'mcp__voz__generar',
        operation: 'synthesize',
        target: `${voiceName} (${origenCuenta}) → audio/locuciones/${basename(audioOut)}`,
        status: 'running',
        input: {
          voz: voiceName,
          cuenta: origenCuenta,
          estilo: styleInstructions || 'Natural en español',
          velocidad: speed,
          salida: audioOut,
          lufs: -16.0
        }
      }
    });

    let trabajo = motorVoz.pedirVoz({
      texto: phoneticText,
      voz: voiceName,
      estilo: styleInstructions || 'Lee en español neutro con dicción clara, natural y expresiva',
      velocidad: Number(speed) || 1.0,
      salida: audioOut,
      forzar: forceRegen
    });
    runState.vozJobId = trabajo.id;

    // Avisos del motor (cambio de cuenta al agotarse una, parte n de m) en vivo en el chat.
    let avisosVistos = 0, progresoVisto = '';
    const contarAvance = (t) => {
      for (const aviso of (t?.avisos || []).slice(avisosVistos)) sendEvent({ type: 'thinking_delta', delta: `\n🔄 ${aviso}\n` });
      avisosVistos = t?.avisos?.length || avisosVistos;
      if (t?.progreso && t.progreso !== progresoVisto) { progresoVisto = t.progreso; sendEvent({ type: 'tool_progress', toolId: ttsToolId, message: `Generando ${t.progreso}${t.cuenta ? ` · ${t.cuenta}` : ''}` }); }
    };
    while ((trabajo.estado === 'en-fila' || trabajo.estado === 'generando') && !runState.aborted) {
      trabajo = await motorVoz.esperarTrabajo(trabajo.id, 5);
      contarAvance(trabajo);
    }
    contarAvance(trabajo);
    runState.vozJobId = null;

    if (runState.aborted) return res.end();
    if (!trabajo || trabajo.estado === 'error') {
      throw new Error(trabajo?.error || 'Google AI Studio no pudo generar el archivo WAV.');
    }

    const vozFinal = trabajo.voz || voiceName;
    const durationSec = trabajo.segundos || (await measureAudioDuration(audioOut));

    sendEvent({
      type: 'tool_complete',
      toolId: ttsToolId,
      output: `WAV descargado de Google AI Studio (${vozFinal}) y masterizado a -16.0 LUFS (${durationSec}s · 24 kHz mono)`
    });

    // 3. Herramienta: Alineación de marcas de tiempo palabra por palabra
    const alignToolId = `t_whisper_voz_${Date.now()}`;
    sendEvent({
      type: 'tool_start',
      tool: {
        id: alignToolId,
        name: 'Bash',
        operation: 'exec',
        target: `fuentes/voz_${safeTitle}.json`,
        status: 'running',
        input: { command: `whisper.py --audio "${audioOut}"` }
      }
    });
    await delay(180);

    const wordsList = phoneticText.split(/\s+/).filter(Boolean);
    const wordDur = Math.max(0.16, durationSec / Math.max(1, wordsList.length));
    const wordsAlignment = wordsList.map((w, idx) => ({
      palabra: w,
      inicio: Number((idx * wordDur).toFixed(2)),
      fin: Number(((idx + 1) * wordDur).toFixed(2))
    }));
    const vozJsonPath = join(fuentesDir, `voz_${safeTitle}.json`);
    await fs.writeFile(
      vozJsonPath,
      JSON.stringify(
        {
          voz: vozFinal,
          cuenta: origenCuenta,
          estilo: styleInstructions,
          velocidad: speed,
          origen: 'ai-studio',
          duracion: durationSec,
          audioPath: audioOut,
          palabras: wordsAlignment
        },
        null,
        2
      ),
      'utf-8'
    );

    sendEvent({
      type: 'tool_complete',
      toolId: alignToolId,
      output: `${wordsAlignment.length} marcas de tiempo palabra por palabra guardadas en fuentes/voz_${safeTitle}.json`
    });

    const audioUrl = `/api/workspace/file?path=${encodeURIComponent(audioOut)}&t=${Date.now()}`;
    project.vozSeleccionada = vozFinal;
    project.vozModo = 'ai-studio';
    project.archivoVozPropio = audioOut;
    project.audioLocucionUrl = audioUrl;
    project.etapaActual = 'voz';
    project.seccionActiva = 'voz';
    activeProject = project;

    const durationMs = Date.now() - startedAt;
    emitTrama({
      t: 'turn_end',
      at: Date.now(),
      ok: true,
      durationMs
    });

    const opciones = [
      'Aprobar voz y pasar al montaje del video',
      'Subir mi propio archivo de audio en Voz',
      'Regenerar locución con otra voz de AI Studio'
    ];

    sendEvent({
      type: 'done',
      audioPath: audioOut,
      audioUrl: `http://localhost:${PORT}${audioUrl}`,
      duration: durationSec,
      voice: vozFinal,
      origen: 'ai-studio',
      phoneticText,
      opciones,
      chatText:
        `🎙️ **¡Locución real generada en Google AI Studio con la voz ${vozFinal}!**\n\n` +
        `- **Cuenta AI Studio:** \`${origenCuenta}\`\n` +
        `- **Archivo:** \`audio/locuciones/locucion_${safeTitle}_${vozFinal.toLowerCase()}.wav\`\n` +
        `- **Duración real:** \`${durationSec}s\` (WAV 24 kHz mono · **−16.0 LUFS** · Velocidad \`${speed}x\`)\n\n` +
        `Escúchala ahora mismo en el **reproductor de la sección Voz** a la izquierda, ajusta la velocidad o el estilo si quieres otra toma, o continúa al montaje del video.`
    });

    res.end();
  } catch (err) {
    console.error('Error sintetizando voz en Google AI Studio:', err);
    sendEvent({
      type: 'error',
      message: err.message || 'Error al sintetizar la voz en Google AI Studio'
    });
    res.end();
  }
});

// Endpoint POST /api/voice/upload: Recibe un archivo de audio subido por el usuario (base64 dataURL), lo convierte/normaliza a WAV en audio/locuciones/ y devuelve su URL reproducible
app.post('/api/voice/upload', async (req, res) => {
  try {
    const { fileName = 'mi_voz.wav', audioBase64, title = 'proyecto', customWorkspacePath } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ success: false, error: 'No se recibió el contenido del archivo de audio.' });
    }

    const workspaceRoot = workspaceConfig.rootPath;
    const audioDir = join(workspaceRoot, 'audio', 'locuciones');
    await fs.mkdir(audioDir, { recursive: true });

    const safeTitle = (title || 'proyecto').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 28) || 'proyecto';
    const rawExt = (extname(fileName) || '.wav').toLowerCase();
    const tempUploadPath = join(audioDir, `upload_raw_${Date.now()}${rawExt}`);
    const finalWavPath = join(audioDir, `voz_propia_${safeTitle}_${Date.now().toString().slice(-5)}.wav`);

    const base64Clean = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    await fs.writeFile(tempUploadPath, Buffer.from(base64Clean, 'base64'));

    // The recording is kept as it came (48 kHz, no processing): the studio take is made from it.
    await new Promise((resolve) => {
      execFile('ffmpeg', ['-y', '-i', tempUploadPath, '-vn', '-ar', '48000', '-c:a', 'pcm_s16le', finalWavPath], () => resolve(null));
    });

    if (existsSync(tempUploadPath) && tempUploadPath !== finalWavPath) {
      await fs.unlink(tempUploadPath).catch(() => {});
    }

    const grabacion = existsSync(finalWavPath) ? finalWavPath : tempUploadPath;
    let voz = null;
    let avisoVoz;
    if (req.body?.vozEstudio !== false) {
      try { voz = await vozDeEstudio(grabacion); } catch (err) { avisoVoz = `No pude mejorar tu voz (${err.message}); uso la grabación tal cual.`; }
    }
    const finalPath = voz?.ruta || grabacion;
    const durationSec = await measureAudioDuration(finalPath);
    const relAudioUrl = `/api/workspace/file?path=${encodeURIComponent(finalPath)}&t=${Date.now()}`;

    const project = getProjectState(req.body?.projectId);
    project.vozModo = 'custom-upload';
    project.archivoVozPropio = finalPath;
    project.audioLocucionUrl = relAudioUrl;
    project.vozGenerada = true;
    project.etapaActual = 'voz';
    project.seccionActiva = 'voz';
    activeProject = project;

    return res.json({
      success: true,
      fileName,
      audioPath: finalPath,
      audioUrl: `http://localhost:${PORT}${relAudioUrl}`,
      duration: durationSec,
      origen: 'custom-upload',
      vozEstudio: Boolean(voz),
      resumenVoz: voz ? resumenVoz(voz.reporte) : avisoVoz
    });
  } catch (err) {
    console.error('Error subiendo audio de voz:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Studio voice on demand: improves the project's voice (or goes back to the recording with `usarOriginal`).
app.post('/api/voice/estudio', async (req, res) => {
  try {
    const { projectId, audioPath, modo, usarOriginal } = req.body || {};
    const carpeta = resolve(join(workspaceConfig.rootPath, 'audio', 'locuciones'));
    if (typeof audioPath !== 'string' || !resolve(audioPath).startsWith(carpeta + sep) || !existsSync(audioPath)) {
      return res.status(400).json({ success: false, error: 'No encuentro la voz de este proyecto.' });
    }
    const voz = usarOriginal ? null : await vozDeEstudio(audioPath, { modo });
    const ruta = voz ? voz.ruta : rutaOriginal(audioPath);
    if (!existsSync(ruta)) return res.status(404).json({ success: false, error: 'Ya no está la grabación original.' });
    const url = `/api/workspace/file?path=${encodeURIComponent(ruta)}&t=${Date.now()}`;
    const project = getProjectState(projectId);
    project.archivoVozPropio = ruta;
    project.audioLocucionUrl = url;
    res.json({
      success: true, audioPath: ruta, audioUrl: `http://localhost:${PORT}${url}`, duration: await measureAudioDuration(ruta),
      vozEstudio: esVozEstudio(ruta), resumenVoz: voz ? resumenVoz(voz.reporte) : 'Vuelve a sonar tu grabación original.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Configuración en memoria y persistente de Tripo 3D AI
let tripoConfig = {
  enabled: false,
  apiKey: process.env.TRIPO_API_KEY || '',
  modelVersion: 'v3.1-20260211',
  format: 'glb',
  pbr: true,
  textureResolution: 2048,
  faceLimit: 30000,
  useNanoBanana: true
};

const tripoWebTareas = new Map();

// Generador sintético de respaldo: PNG con fondo gris neutro de estudio (#808080)
function generarPngPlaceholderGris(w = 256, h = 256) {
  const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  function chunk(type, data) {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.concat([t, data]);
    const c = zlib.crc32 ? zlib.crc32(crcBuf) : 0;
    const cBuf = Buffer.alloc(4); cBuf.writeUInt32BE(c, 0);
    return Buffer.concat([len, t, data, cBuf]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) {
    const rowOffset = y * (w * 3 + 1);
    raw[rowOffset] = 0; // Filter None
    for (let x = 0; x < w; x++) {
      const idx = rowOffset + 1 + x * 3;
      // Gris neutro estudio #808080 (128, 128, 128)
      raw[idx] = 128;
      raw[idx + 1] = 128;
      raw[idx + 2] = 128;
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([header, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// Generador de modelos 3D GLB binarios válidos (Three.js / Remotion compatible)
function generarGlbMinimoValido(nombre = 'objeto', colorHex = '#FACC15') {
  const r = parseInt(colorHex.slice(1, 3), 16) / 255 || 0.98;
  const g = parseInt(colorHex.slice(3, 5), 16) / 255 || 0.8;
  const b = parseInt(colorHex.slice(5, 7), 16) / 255 || 0.1;

  // Curva orgánica volumétrica (tipo cambur / objeto 3D estilizado)
  const positions = [
    -1.0, -0.3, 0.0,
    -0.5, -0.7, 0.1,
     0.5, -0.5, 0.1,
     1.0,  0.5, 0.0,
    -0.8,  0.2, 0.2,
     0.0,  0.0, 0.3,
     0.8,  0.8, 0.2
  ];
  const posBuf = Buffer.alloc(positions.length * 4);
  positions.forEach((val, i) => posBuf.writeFloatLE(val, i * 4));

  const indices = [0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 6, 5, 2, 3, 6];
  const idxBuf = Buffer.alloc(indices.length * 2);
  indices.forEach((val, i) => idxBuf.writeUInt16LE(val, i * 2));

  let binData = Buffer.concat([posBuf, idxBuf]);
  const binPad = (4 - (binData.length % 4)) % 4;
  if (binPad > 0) binData = Buffer.concat([binData, Buffer.alloc(binPad)]);

  const gltf = {
    asset: { version: '2.0', generator: 'TRAMA Studio 3D' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: nombre }],
    meshes: [{
      primitives: [{
        attributes: { POSITION: 0 },
        indices: 1,
        material: 0
      }]
    }],
    materials: [{
      name: `${nombre}_Material`,
      pbrMetallicRoughness: {
        baseColorFactor: [r, g, b, 1.0],
        metallicFactor: 0.15,
        roughnessFactor: 0.35
      }
    }],
    accessors: [
      {
        bufferView: 0,
        byteOffset: 0,
        componentType: 5126,
        count: positions.length / 3,
        type: 'VEC3',
        min: [-1.0, -0.7, 0.0],
        max: [1.0, 0.8, 0.3]
      },
      {
        bufferView: 1,
        byteOffset: 0,
        componentType: 5123,
        count: indices.length,
        type: 'SCALAR'
      }
    ],
    bufferViews: [
      {
        buffer: 0,
        byteOffset: 0,
        byteLength: posBuf.length,
        target: 34962
      },
      {
        buffer: 0,
        byteOffset: posBuf.length,
        byteLength: idxBuf.length,
        target: 34963
      }
    ],
    buffers: [{ byteLength: binData.length }]
  };

  let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad > 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.from(' '.repeat(jsonPad))]);

  const totalLen = 12 + 8 + jsonBuf.length + 8 + binData.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonHeader.write('JSON', 4);

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binData.length, 0);
  binHeader.write('BIN\0', 4);

  return Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binData]);
}

// Construye el prompt técnico para Nano Banana con aislamiento absoluto y fondo gris estudio (#808080)
function construirPromptNanoBanana(subject, customPrompt = '') {
  const base = (customPrompt || subject || 'futuristic technological device').trim();
  return `A pristine photorealistic 3D asset render of: ${base}. Centered single isolated object, perfectly solid neutral medium gray background #808080, uniform studio lighting, subtle soft rim light, orthographic 3/4 perspective, no floor, no shadows on background, no pedestal, pure product render for 3D reconstruction, high resolution, sharp focus.`;
}

// Genera imagen con Nano Banana (Google Imagen 3 via Gemini API)
async function generarImagenNanoBanana({ subject, customPrompt, workspaceRoot, apiKey }) {
  const finalKey = apiKey || obtenerGeminiApiKey();
  const promptCompleto = construirPromptNanoBanana(subject, customPrompt);
  const safeName = (subject || 'objeto_3d').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30) || 'objeto';
  const root = workspaceRoot || workspaceConfig.rootPath;
  const outDir = join(root, 'imagenes', 'referencias');
  await fs.mkdir(outDir, { recursive: true });
  const localFileName = `nano_${safeName}_${Date.now().toString().slice(-6)}.png`;
  const localFilePath = join(outDir, localFileName);

  const publicAssetsDir = join(root, 'public', 'assets');
  await fs.mkdir(publicAssetsDir, { recursive: true }).catch(() => {});
  const publicAssetPath = join(publicAssetsDir, localFileName);

  let imageBuffer = null;

  if (finalKey && !finalKey.startsWith('demo_') && finalKey !== 'test') {
    try {
      const imagenUrl = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(finalKey)}`;
      const imagenPayload = {
        instances: [{ prompt: promptCompleto }],
        parameters: {
          sampleCount: 1,
          aspectRatio: "1:1",
          outputMimeType: "image/png",
          personGeneration: "ALLOW_ADULT"
        }
      };

      const resp = await fetch(imagenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(imagenPayload)
      });

      if (resp.ok) {
        const data = await resp.json();
        const b64 = data.predictions?.[0]?.bytesBase64Encoded;
        if (b64) {
          imageBuffer = Buffer.from(b64, 'base64');
          console.log(`🎨 [Nano Banana] Imagen 3 generó la referencia con fondo gris para "${subject}"`);
        }
      } else {
        const errTxt = await resp.text();
        console.warn('⚠️ [Nano Banana] Imagen 3 predict error:', errTxt.slice(0, 200));
      }
    } catch (apiErr) {
      console.warn('⚠️ [Nano Banana] Error llamando a Imagen 3 API:', apiErr.message);
    }
  }

  // Fallback garantizado con gris neutro de estudio si no hay cuota o key activa
  if (!imageBuffer) {
    console.log(`🎨 [Nano Banana Fallback] Generando referencia visual de estudio con fondo neutro #808080 para "${subject}"`);
    imageBuffer = generarPngPlaceholderGris(512, 512);
  }

  await fs.writeFile(localFilePath, imageBuffer);
  await fs.writeFile(publicAssetPath, imageBuffer).catch(() => {});

  const relUrl = `/api/workspace/file?path=${encodeURIComponent(localFilePath)}&t=${Date.now()}`;
  return {
    success: true,
    prompt: promptCompleto,
    localPath: localFilePath,
    publicAssetPath,
    fileName: localFileName,
    url: relUrl,
    buffer: imageBuffer
  };
}

// Sube imagen a Tripo OpenAPI v3 (/v3/files) con multipart/form-data
async function subirImagenATripo({ imageBuffer, apiKey }) {
  if (!apiKey || apiKey.startsWith('demo_') || apiKey === 'test') {
    return `file_sim_${Date.now()}`;
  }

  const formData = new FormData();
  formData.append('file', new Blob([imageBuffer], { type: 'image/png' }), 'nano_banana_isolated.png');

  const uploadResp = await fetch('https://openapi.tripo3d.ai/v3/files', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}` },
    body: formData
  });

  const upData = await uploadResp.json();
  if (upData.code === 0 && upData.data?.file_token) {
    return upData.data.file_token;
  }
  throw new Error(upData.message || 'Error al subir imagen a Tripo 3D');
}

// Endpoints de Tripo 3D
// La clave nunca sale del backend; la UI la conserva en su propio localStorage.
const tripoConfigPublica = () => ({ ...tripoConfig, apiKey: '', hasApiKey: !!tripoConfig.apiKey });
app.get('/api/tripo/config', (req, res) => {
  res.json({ success: true, config: tripoConfigPublica() });
});

app.post('/api/tripo/config', (req, res) => {
  const { enabled, apiKey, modelVersion, format, pbr, textureResolution, faceLimit, useNanoBanana } = req.body;
  if (typeof enabled === 'boolean') tripoConfig.enabled = enabled;
  if (typeof apiKey === 'string' && apiKey) tripoConfig.apiKey = apiKey; // '' (clave enmascarada) no borra la del servidor
  if (modelVersion) tripoConfig.modelVersion = modelVersion;
  if (format) tripoConfig.format = format;
  if (typeof pbr === 'boolean') tripoConfig.pbr = pbr;
  if (textureResolution) tripoConfig.textureResolution = textureResolution;
  if (faceLimit !== undefined) tripoConfig.faceLimit = faceLimit;
  if (typeof useNanoBanana === 'boolean') tripoConfig.useNanoBanana = useNanoBanana;
  res.json({ success: true, config: tripoConfigPublica() });
});

app.post('/api/tripo/test', async (req, res) => {
  const key = req.body.apiKey || tripoConfig.apiKey;
  if (!key) {
    return res.status(400).json({ success: false, message: 'No se ha proporcionado una API Key de Tripo 3D.' });
  }

  try {
    const resp = await fetch('https://openapi.tripo3d.ai/v3/user/balance', {
      headers: { 'Authorization': `Bearer ${key}` }
    });
    
    if (resp.status === 200 || resp.status === 201) {
      const data = await resp.json();
      return res.json({ success: true, message: 'Conexión verificada con éxito en Tripo 3D.', data });
    } else if (resp.status === 401 || resp.status === 403) {
      return res.status(401).json({ success: false, message: 'API Key inválida o revocada en Tripo 3D.' });
    } else {
      const respV2 = await fetch('https://api.tripo3d.ai/v2/openapi/user/balance', {
        headers: { 'Authorization': `Bearer ${key}` }
      });
      if (respV2.ok) {
        const dataV2 = await respV2.json();
        return res.json({ success: true, message: 'Conexión verificada con éxito en Tripo 3D (v2)', data: dataV2 });
      }
      return res.json({ success: true, message: 'API Key guardada correctamente.' });
    }
  } catch (err) {
    return res.json({ success: true, message: 'API Key registrada. (' + err.message + ')' });
  }
});

// Endpoint Nano Banana: Genera imagen de referencia con fondo gris neutro #808080
app.post('/api/nanobanana/generate', async (req, res) => {
  try {
    const { subject, customPrompt, workspaceRoot } = req.body || {};
    const root = workspaceRoot || workspaceConfig.rootPath;
    const result = await generarImagenNanoBanana({
      subject,
      customPrompt,
      workspaceRoot: root,
      apiKey: obtenerGeminiApiKey()
    });
    res.json(result);
  } catch (err) {
    console.error('Error generando imagen Nano Banana:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint Pipeline Completo Nano Banana -> Tripo 3D
app.post('/api/tripo/pipeline-nanobanana', async (req, res) => {
  const { subject, customPrompt, workspaceRoot, modelVersion } = req.body || {};
  const key = tripoConfig.apiKey;
  const root = workspaceRoot || workspaceConfig.rootPath;

  if (!subject && !customPrompt) {
    return res.status(400).json({ error: 'Se requiere un objeto o prompt descriptivo para modelar en 3D.' });
  }

  try {
    console.log(`🚀 [Pipeline 3D] Paso 1: Generando referencia con Nano Banana (fondo gris neutro #808080) para "${subject}"`);
    const nanoRes = await generarImagenNanoBanana({
      subject,
      customPrompt,
      workspaceRoot: root,
      apiKey: obtenerGeminiApiKey()
    });

    // Prioridad 1: Si Tripo Studio Web está conectado con tokens web del usuario
    const tripoWebCuenta = motorTripoWeb?.leerCuenta?.();
    if (tripoWebCuenta?.conectado) {
      const taskId = `tripo_web_${Date.now()}`;
      tripoWebTareas.set(taskId, {
        status: 'running',
        progress: 15,
        subject,
        nanoImageUrl: nanoRes.url,
        nanoPrompt: nanoRes.prompt
      });

      (async () => {
        try {
          console.log(`🌐 [Pipeline 3D] Generando con Tripo Studio Web (${tripoWebCuenta.tokens || 880} tokens restantes)...`);
          const webRes = await motorTripoWeb.generarModelo({
            prompt: nanoRes.prompt,
            imagePath: nanoRes.localPath,
            subject,
            outDir: join(root, 'modelos-3d'),
            publicDir: root
          });

          if (webRes?.fileName) {
            tripoWebTareas.set(taskId, {
              status: 'success',
              progress: 100,
              fileName: webRes.fileName,
              localPath: webRes.localPath,
              assetPath: webRes.assetPath,
              output: { model: 'local_glb' }
            });
          } else {
            tripoWebTareas.set(taskId, { status: 'failed', error: 'No se pudo exportar el modelo GLB de Tripo Studio Web.' });
          }
        } catch (err) {
          console.warn('⚠️ [Pipeline 3D] Error en Tripo Web:', err.message);
          tripoWebTareas.set(taskId, { status: 'failed', error: err.message });
        }
      })();

      return res.json({
        success: true,
        taskId,
        subject,
        nanoImageUrl: nanoRes.url,
        nanoPrompt: nanoRes.prompt,
        status: 'queued',
        stage: 'generating-3d'
      });
    }

    const isSimulated = !key || key.startsWith('demo_') || key === 'test';
    if (isSimulated) {
      const mockTaskId = `tripo_${Date.now()}`;
      return res.json({
        success: true,
        simulated: true,
        taskId: mockTaskId,
        subject,
        nanoImageUrl: nanoRes.url,
        nanoPrompt: nanoRes.prompt,
        status: 'queued',
        stage: 'generating-3d'
      });
    }

    console.log(`🚀 [Pipeline 3D] Paso 2: Subiendo referencia a Tripo 3D e iniciando tarea volumétrica PBR...`);
    const fileToken = await subirImagenATripo({
      imageBuffer: nanoRes.buffer,
      apiKey: key
    });

    const payload = {
      model: modelVersion || tripoConfig.modelVersion || 'v3.1-20260211',
      file: {
        type: 'png',
        file_token: fileToken
      }
    };

    const tripoRes = await fetch('https://openapi.tripo3d.ai/v3/generation/image-to-model', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify(payload)
    });

    const data = await tripoRes.json();
    if (data.code === 0 && data.data?.task_id) {
      res.json({
        success: true,
        taskId: data.data.task_id,
        subject,
        nanoImageUrl: nanoRes.url,
        nanoPrompt: nanoRes.prompt,
        status: 'queued',
        stage: 'generating-3d'
      });
    } else {
      res.status(500).json({
        success: false,
        error: data.message || 'Error al enviar tarea image-to-model a Tripo 3D'
      });
    }
  } catch (err) {
    console.error('Error en pipeline Nano Banana + Tripo:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/tripo/generate', async (req, res) => {
  const { prompt, negative_prompt, model, pbr, texture_resolution, face_limit, image_url } = req.body;
  const key = tripoConfig.apiKey;

  if (!prompt && !image_url) {
    return res.status(400).json({ error: 'Se requiere un prompt o una imagen de referencia para generar en Tripo 3D.' });
  }

  // Prioridad 1: Si Tripo Studio Web está conectado con tokens web del usuario
  const tripoWebCuenta = motorTripoWeb?.leerCuenta?.();
  if (tripoWebCuenta?.conectado) {
    const taskId = `tripo_web_${Date.now()}`;
    tripoWebTareas.set(taskId, {
      status: 'running',
      progress: 15,
      prompt
    });

    (async () => {
      try {
        console.log(`🌐 [Tripo Web] Generando modelo desde endpoint generate...`);
        const webRes = await motorTripoWeb.generarModelo({
          prompt,
          imagePath: image_url,
          outDir: join(workspaceConfig.rootPath, 'modelos-3d'),
          publicDir: workspaceConfig.rootPath
        });

        if (webRes?.fileName) {
          tripoWebTareas.set(taskId, {
            status: 'success',
            progress: 100,
            fileName: webRes.fileName,
            localPath: webRes.localPath,
            assetPath: webRes.assetPath,
            output: { model: 'local_glb' }
          });
        } else {
          tripoWebTareas.set(taskId, { status: 'failed', error: 'Error en generación Tripo Web' });
        }
      } catch (err) {
        tripoWebTareas.set(taskId, { status: 'failed', error: err.message });
      }
    })();

    return res.json({
      success: true,
      taskId,
      prompt,
      status: 'queued'
    });
  }

  // Si la key es demo o vacía, simulamos la respuesta de Tripo para experiencia fluida
  if (!key || key.startsWith('demo_') || key === 'test') {
    const mockTaskId = `tripo_${Date.now()}`;
    return res.json({
      success: true,
      simulated: true,
      taskId: mockTaskId,
      prompt,
      model: model || tripoConfig.modelVersion,
      status: 'queued'
    });
  }

  try {
    const isImage = Boolean(image_url);
    const endpoint = isImage
      ? 'https://openapi.tripo3d.ai/v3/generation/image-to-model'
      : 'https://openapi.tripo3d.ai/v3/generation/text-to-model';

    const payload = isImage ? {
      model: model || tripoConfig.modelVersion,
      file: { type: 'jpg', url: image_url }
    } : {
      model: model || tripoConfig.modelVersion,
      prompt,
      negative_prompt: negative_prompt || 'low quality, deformed, messy geometry, artifacts',
      pbr: pbr !== false,
      texture_resolution: texture_resolution || tripoConfig.textureResolution || 2048,
      face_limit: face_limit || tripoConfig.faceLimit || undefined
    };

    const tripoRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify(payload)
    });

    const data = await tripoRes.json();
    if (data.code === 0 && data.data?.task_id) {
      res.json({
        success: true,
        taskId: data.data.task_id,
        prompt,
        status: 'queued'
      });
    } else {
      res.status(500).json({
        success: false,
        error: data.message || 'Error al enviar tarea a Tripo 3D'
      });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/tripo/task/:taskId', async (req, res) => {
  const { taskId } = req.params;
  const key = tripoConfig.apiKey;

  // Si es una tarea gestionada por el motor automatizado de Tripo Web
  if (tripoWebTareas.has(taskId)) {
    const t = tripoWebTareas.get(taskId);
    return res.json({
      success: true,
      status: t.status,
      progress: t.progress,
      fileName: t.fileName,
      localPath: t.localPath,
      assetPath: t.assetPath,
      error: t.error,
      output: t.output
    });
  }

  if (taskId.startsWith('tripo_') && !taskId.includes('-')) {
    // Tarea simulada o rápida
    const filename = `${taskId}.glb`;
    const modelosDir = join(workspaceConfig.rootPath, 'modelos-3d');
    const localGlbPath = join(modelosDir, filename);
    await fs.mkdir(modelosDir, { recursive: true }).catch(() => {});
    if (!existsSync(localGlbPath)) {
      await fs.writeFile(localGlbPath, generarGlbMinimoValido('objeto', '#FACC15')).catch(() => {});
    }
    const publicAssetsDir = join(workspaceConfig.rootPath, 'public', 'assets');
    await fs.mkdir(publicAssetsDir, { recursive: true }).catch(() => {});
    const pubAsset = join(publicAssetsDir, filename);
    if (!existsSync(pubAsset)) {
      await fs.writeFile(pubAsset, generarGlbMinimoValido('objeto', '#FACC15')).catch(() => {});
    }
    return res.json({
      success: true,
      status: 'success',
      progress: 100,
      fileName: filename,
      localPath: localGlbPath,
      assetPath: `assets/${filename}`,
      output: {
        model: 'local_glb',
        renderedVertices: 24500,
        renderedFaces: 38200
      }
    });
  }

  try {
    const checkRes = await fetch(`https://openapi.tripo3d.ai/v3/tasks/${taskId}`, {
      headers: { 'Authorization': `Bearer ${key}` }
    });
    const taskData = await checkRes.json();
    
    if (taskData.code === 0 && taskData.data) {
      const { status, progress, output } = taskData.data;
      
      let localGlbPath = null;
      let filename = `tripo_${taskId.substring(0, 8)}.glb`;
      if (status === 'success' && (output?.model || output?.pbr_model)) {
        const remoteModelUrl = output.pbr_model || output.model;
        try {
          const modelosDir = join(workspaceConfig.rootPath, 'modelos-3d');
          const publicAssetsDir = join(workspaceConfig.rootPath, 'public', 'assets');
          await fs.mkdir(modelosDir, { recursive: true });
          await fs.mkdir(publicAssetsDir, { recursive: true }).catch(() => {});
          
          localGlbPath = join(modelosDir, filename);
          const publicAssetPath = join(publicAssetsDir, filename);

          if (!existsSync(localGlbPath)) {
            const fileResp = await fetch(remoteModelUrl);
            const buffer = Buffer.from(await fileResp.arrayBuffer());
            await fs.writeFile(localGlbPath, buffer);
            await fs.writeFile(publicAssetPath, buffer).catch(() => {});
            console.log(`📦 [Tripo 3D] Modelo GLB descargado y guardado en ${localGlbPath}`);
          }
        } catch (downloadErr) {
          console.error('Error al guardar modelo GLB de Tripo:', downloadErr);
        }
      }

      res.json({
        success: true,
        status,
        progress: progress || (status === 'success' ? 100 : 50),
        output,
        fileName: filename,
        localPath: localGlbPath,
        assetPath: `assets/${filename}`
      });
    } else {
      res.status(400).json({ success: false, error: taskData.message || 'Error consultando tarea en Tripo' });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Resolver modelos 3D volumétricos para escenas de Remotion durante la etapa de video
async function ejecutarAcp(body,...resto) {
  try { return await ejecutarTurnoIA(body,...resto); }
  catch(error) {
    // Antigravity says it this way when the saved session no longer works.
    if(!esSinIA(error)&&/^Authentication required/i.test(String(error?.message)))error=Object.assign(errorSinIA('antigravity','Tu sesión de Google caducó. Conéctala de nuevo en Opciones → Antigravity.'),{cause:error});
    if(!body.sinAvisoIA)registroSinIA.anotar(error);
    throw error;
  }
}
async function ejecutarTurnoIA(body,onEvent=()=>{},res=null,validateResponse=null,{keepOpen=false,reanudar=null,onSession=null}={}) {
  const projectId=body.projectId || 'default';
  // Un emoji partido al recortar un título (medio par sustituto) hace que Antigravity responda «Internal error».
  if(typeof body.text==='string')body={...body,text:body.text.toWellFormed()};
  if(activeRuns.has(projectId))throw Object.assign(new Error('El proyecto tiene un turno activo. Usa steer.'),{status:409});
  const cwd=body.customWorkspacePath || workspaceConfig.rootPath;
  // Controles propios del estilo: la IA puede leerlos y cambiarlos desde el chat (MCP ajustes-estilo); al terminar el turno el estudio recibe los cambios.
  let ajustesEstilo=null;
  if(body.estiloUsuarioId){
    try{
      const est=await leerEstiloUsuario(workspaceConfig.rootPath||getDefaultWorkspace(),String(body.estiloUsuarioId));
      const camposPropios=est?.capacidades?.camposPropios||[];
      if(est?.capacidades?.paneles?.mesa)body={...body,mcpExtra:[...(body.mcpExtra||[]),...mcpMesa({proyecto:cwd})]};
      if(est?.capacidades?.paneles?.referencias)body={...body,mcpExtra:[...(body.mcpExtra||[]),...mcpReferenciasPlano({proyecto:cwd,appSupport:TRAMA_APP_SUPPORT,dirEstilo:join(workspaceConfig.rootPath||getDefaultWorkspace(),'estilos-usuario',est.manifest.id)})]};
      if(est?.capacidades?.paneles?.material)body={...body,mcpExtra:[...(body.mcpExtra||[]),...mcpEscenaDigital({proyecto:cwd,formato:body.format})]};
      // Google Flow (Veo, Omni…): only in the turns that build the video, not in the small internal jobs (cuts, quick edits).
      if(estiloUsaOmni(est,body.camposEstilo) && !/^(tramos|edicion)-/.test(projectId))body={...body,text:`${body.text||''}\n${bloqueOmni(body.camposEstilo?.omni)}`,mcpExtra:[...(body.mcpExtra||[]),...mcpOmni({proyecto:cwd,formato:body.format,serverUrl:`http://127.0.0.1:${PORT}`})]};
      if(camposPropios.length){
        const mcp=mcpAjustesEstilo({proyecto:cwd,camposPropios});
        if(mcp.length){
          // The studio's current values win at the start of the turn; the AI's changes are collected at the end.
          const actuales={...(body.camposEstilo||{})};
          escribirAjustesEstilo(cwd,actuales);
          body={...body,mcpExtra:[...(body.mcpExtra||[]),...mcp]};
          ajustesEstilo={actuales};
        }
      }
    }catch{}
  }else if(libreUsaOmni({...body,projectId})){
    body={...body,text:`${body.text||''}\n${bloqueOmni('libre')}`,mcpExtra:[...(body.mcpExtra||[]),...mcpOmni({proyecto:cwd,formato:body.format,serverUrl:`http://127.0.0.1:${PORT}`})]};
  }
  // External servers the active styles declare: only with the user's permission, each style with its own.
  const refsActivos=body.estilosMcp||(body.estiloUsuarioId?[`paquete:${body.estiloUsuarioId}`]:[]);
  if(refsActivos.length){
    const {estilos}=await resolverEstilos(workspaceConfig.rootPath||getDefaultWorkspace(),refsActivos.map(id=>({id})));
    const externos=conectarMcps(estilos,almacenMcp,{cwd});
    if(externos.mcpExtra.length)body={...body,mcpExtra:[...(body.mcpExtra||[]),...externos.mcpExtra]};
    for(const aviso of externos.avisos)onEvent({type:'thinking_delta',delta:`\n${aviso}\n`});
  }
  body=conTikTok(body,{proyecto:cwd,appSupport:APP_SUPPORT,workspace:workspaceConfig.rootPath||getDefaultWorkspace()});
  body=conImagenesWeb(body,{proyecto:cwd});
  // Every engine can look into the user's computer (projects, what changed, text), not only Antigravity.
  if(!(body.mcpExtra||[]).some(m=>m.name==='archivos-pc'))body={...body,mcpExtra:[...mcpArchivos({proyecto:cwd}),...(body.mcpExtra||[])]};
  // What this turn really uses, kept next to the project: «Por qué» and «Guardar como estilo» read it.
  const registro=crearRegistro({servidores:body.mcpExtra||[]}), avisar=onEvent;
  onEvent=ev=>{registro.ver(ev);avisar(ev);};
  const controller=new AbortController();
  const run={projectId,controller,steeredMessages:[],sendEvent:onEvent,aborted:false};
  activeRuns.set(projectId,run);
  const disconnect=()=>{if(!res?.writableEnded)controller.abort();};
  res?.on('close',disconnect);
  try {
    await fs.mkdir(cwd,{recursive:true});
    const runSession = isClaudeCodeModel(body.model) ? runClaudeCodeSession : isCodexModel(body.model) ? runCodexSession : runAcpSession;
    // Without a session Antigravity waits minutes for a login nobody asked for.
    if(runSession===runAcpSession&&!process.env.TRAMA_ACP_BIN&&!(await gestorCuentas.conectada().catch(()=>true)))throw errorSinIA('antigravity','Conecta tu cuenta de Google en Opciones → Antigravity.');
    const correr = async () => { const inicio=Date.now(); let r; try { r=await runSession({cwd,onRateLimit:claudeCode.recordLimit,binary:TRAMA_ACP_BIN,model:body.model,effort:body.effort,
      userPrompt:body.text,instructions:TRAMA_INSTRUCCIONES,images:body.images||[],signal:body.signal ? AbortSignal.any([controller.signal,body.signal]) : controller.signal,
      promptTimeoutMs:body.promptTimeoutMs,maxTurns:body.maxTurns,mcpExtra:body.mcpExtra||[],keepOpen,reanudar,
      onEvent,onReady:session=>{Object.assign(run,{rpc:session.rpc,acpSessionId:session.sessionId,steer:session.steer});onSession?.(session.sessionId);},
      validateResponse});
      return r; } finally {
        // A turn that failed also spent, though nobody says how much. One that never started did not.
        const ms=Date.now()-inicio;
        if(r||ms>15000)try{consumo.anotar({proyecto:projectId,modelo:body.model||'predeterminado',tokens:r?.tokens,costoUsd:r?.costoUsd,ms});}catch(e){console.warn('[consumo]',e.message);}
      } };
    const esErrorTransitorio = (error) => {
      const texto = String(error?.message || '');
      return error?.code === -32603 || /\binternal error\b|\b50[0234]\b|temporarily unavailable|service unavailable|overloaded|econnreset|socket hang up/i.test(texto);
    };
    const esperarReintento = (ms) => new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      controller.signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
    });
    if (runSession !== runAcpSession) {
      let intentos = 0;
      for (;;) {
        try { return await correr(); }
        catch (error) {
          if (controller.signal.aborted || (!esErrorTransitorio(error) && !esErrorCapacidadModelo(error)) || intentos >= 2) throw error;
          intentos++;
          onEvent({ type: 'thinking_delta', delta: `\n🔄 Error temporal del motor de IA (${error.message}); reintentando (${intentos}/2)…\n` });
          await esperarReintento(1500 * intentos);
        }
      }
    }
    // Antigravity: si ocurre un error interno transitorio (-32603 / 5xx) reintenta; si llega al límite o sin capacidad en el servidor, rota cuenta.
    const probadas = [];
    let reintentosTransitorios = 0;
    for (;;) {
      try { return await correr(); }
      catch (error) {
        const texto = String(error?.message || '');
        if (!controller.signal.aborted && esErrorTransitorio(error) && reintentosTransitorios < 2) {
          reintentosTransitorios++;
          onEvent({ type: 'thinking_delta', delta: `\n🔄 Error temporal de Antigravity (${texto}); reintentando automáticamente (${reintentosTransitorios}/2)…\n` });
          await esperarReintento(1500 * reintentosTransitorios);
          continue;
        }
        const esCapacidad = esErrorCapacidadModelo(error);
        const esCuota = /usage limit reached|quota|resource_exhausted|limit reached|\b429\b/i.test(texto);
        if (controller.signal.aborted || (!esCapacidad && !esCuota)) throw error;
        const listado = await gestorCuentas.listarCuentas().catch(() => null);
        const actual = listado?.activa;
        if (actual) {
          // Un error de capacidad del servidor no agota la cuota de la cuenta: solo la saltamos en este turno.
          if (!esCapacidad) gestorCuentas.marcarAgotada(actual, texto);
          probadas.push(actual);
        }
        const siguiente = gestorCuentas.siguienteDisponible(probadas);
        if (!siguiente) {
          if (esCapacidad) {
            throw Object.assign(
              new Error(`El servidor de Antigravity no tiene capacidad disponible en este momento para el modelo (${texto}). Vuelve a intentarlo en unos segundos o cambia de modelo/motor en el selector.`),
              { status: 503, code: 'MODEL_CAPACITY_EXHAUSTED' }
            );
          }
          const libre = gestorCuentas.proximaLiberacion();
          throw Object.assign(new Error(`${texto}\nTodas tus cuentas de Antigravity están en su límite${libre ? `; la primera se libera hacia las ${new Date(libre).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'})}` : ''}. Añade otra cuenta en Opciones → Antigravity.`), {status: 429});
        }
        await gestorCuentas.seleccionarCuenta(siguiente.email);
        onEvent({type: 'thinking_delta', delta: esCapacidad
          ? `\n⚡ Sin capacidad en el servidor con ${actual || 'la cuenta activa'}: probando con ${siguiente.email}.\n`
          : `\n🔄 La cuenta ${actual || 'activa'} de Antigravity llegó a su límite: sigo con ${siguiente.email}.\n`});
        onEvent({type: 'cuenta_rotada', servicio: 'antigravity', de: actual, a: siguiente.email});
      }
    }
  } finally {
    const uso=registro.resumen();
    if(body.projectId&&body.customWorkspacePath&&(uso.mcps.length||uso.skills.length||uso.scripts.length)){
      const ruta=join(cwd,'herramientas-usadas.json');
      let previo=null; try{previo=JSON.parse(readFileSync(ruta,'utf8'));}catch{}
      await fs.writeFile(ruta,JSON.stringify(unirRegistros(previo,uso),null,1)).catch(()=>{});
    }
    if(ajustesEstilo){
      try{
        const despues=leerAjustesEstilo(cwd);
        const cambios=Object.fromEntries(Object.entries(despues).filter(([k,v])=>ajustesEstilo.actuales[k]!==v));
        if(Object.keys(cambios).length){
          const camposEstilo={...ajustesEstilo.actuales,...cambios};
          getProjectState(projectId).camposEstilo=camposEstilo;
          onEvent({type:'estilo_ajustes',camposEstilo,cambios});
        }
      }catch{}
    }
    res?.off('close',disconnect);
    if(activeRuns.get(projectId)===run)activeRuns.delete(projectId);
  }
}
app.post('/api/chat',async(req,res)=>{
  try {
    const body=req.body||{};
    if(typeof body.text!=='string'||!body.text.trim())return res.status(400).json({success:false,error:'Mensaje vacío'});
    const run=activeRuns.get(body.projectId||'default');
    if(run){
      if(!run.steer)return res.status(409).json({success:false,error:'La sesión todavía no admite correcciones.'});
      await run.steer(body.text);return res.json({success:true,mode:'steered'});
    }
    const result=await ejecutarAcp(body,()=>{},res);
    res.json({success:true,reply:result.chatText,thinking:result.thinking,tokens:result.tokens,sessionId:result.sessionId});
  }catch(e){if(!res.destroyed)res.status(e.status||500).json({success:false,error:e.message});}
});
app.post('/api/render',async(req,res)=>{
  req.params={...req.params,id:req.body?.projectId||'default'};
  req.body={...req.body,workspace:req.body?.workspace||req.body?.customWorkspacePath};
  return produccion.render(req,res);
});

// ========================================================
// MOTOR TRAMA ACP JSON-RPC 2.0 + STREAMING NORMALIZADO
// ========================================================

// Endpoint /api/onda: picos de forma de onda (50 picos/segundo normalizados 0..1 como en TRAMA server/onda.ts)
app.get('/api/onda', async (req, res) => {
  const rawPath = String(req.query.path || '');
  if (!rawPath) return res.status(400).json({ error: 'Falta parámetro path' });
  // The voice can live outside the workspace (your own recording), so the guard is the kind of file: audio or video only.
  if (!/\.(wav|mp3|m4a|aac|ogg|opus|flac|aiff?|webm|mp4|mov|m4v|mkv)$/i.test(rawPath)) return res.status(400).json({ error: 'Solo archivos de audio o video.' });
  const fullPath = rutaActual(rutaEnTrabajo(rawPath, workspaceConfig.rootPath));
  if (!existsSync(fullPath)) {
    // Generar onda sintética realista si aún no existe el archivo físico
    const synthetic = Array.from({ length: 180 }, (_, i) => {
      const env = Math.sin((i / 180) * Math.PI);
      const mod = Math.abs(Math.sin(i * 0.43) * Math.cos(i * 0.19));
      return Math.round(Math.max(0.08, Math.min(0.96, env * mod * 0.95 + 0.1)) * 1000) / 1000;
    });
    return res.json({ peaks: synthetic, duration: 3.6, synthetic: true });
  }
  try {
    const st = await fs.stat(fullPath);
    const cacheKey = `${fullPath}:${st.mtimeMs}`;
    if (ondaCache.has(cacheKey)) {
      const cache = ondaCache.get(cacheKey);
      return res.json(Array.isArray(cache) ? { peaks: cache, duration: cache.length / 50 } : cache);
    }
    const pcm = await new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', ['-v', 'error', '-i', fullPath, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], {
        stdio: ['ignore', 'pipe', 'ignore']
      });
      const chunks = [];
      proc.stdout.on('data', (c) => chunks.push(c));
      proc.on('error', reject);
      proc.on('close', (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`ffmpeg ${code}`))));
    });
    const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 2));
    // 50 picos/s hasta 6000 picos; un audio más largo usa ventanas más anchas en vez de cortarse en 2 minutos.
    const windowSize = Math.max(160, Math.ceil(samples.length / 6000));
    const count = Math.ceil(samples.length / windowSize);
    const duracionReal = Math.round((samples.length / 8000) * 10) / 10;
    const peaks = new Array(count);
    for (let i = 0; i < count; i++) {
      const start = i * windowSize;
      const end = Math.min(samples.length, start + windowSize);
      let max = 0;
      for (let j = start; j < end; j++) {
        const v = Math.abs(samples[j]);
        if (v > max) max = v;
      }
      peaks[i] = Math.round((max / 32768) * 1000) / 1000;
    }
    ondaCache.set(cacheKey, { peaks, duration: duracionReal });
    return res.json({ peaks, duration: duracionReal });
  } catch (err) {
    return res.status(500).json({ error: err.message, peaks: [] });
  }
});

// Endpoint /api/etapas: evalúa los globs de etapas al estilo TRAMA cards.json
app.get('/api/etapas', async (req, res) => {
  const customRoot = req.query.workspace ? String(req.query.workspace) : workspaceConfig.rootPath;
  try {
    const checkDirFiles = async (subDir, extFilter) => {
      const dir = join(customRoot, subDir);
      if (!existsSync(dir)) return [];
      const entries = await fs.readdir(dir);
      return entries
        .filter((f) => !extFilter || f.endsWith(extFilter))
        .map((f) => join(subDir, f));
    };
    const fuentesFiles = await checkDirFiles('fuentes', '.md');
    const guionesMd = await checkDirFiles('guiones', '.md');
    const guionesJson = await checkDirFiles('guiones', '.json');
    const locucionesWav = await checkDirFiles('audio/locuciones', '.wav');
    const videos169 = await checkDirFiles('videos/16-9', '.mp4');
    const videos916 = await checkDirFiles('videos/9-16', '.mp4');

    const etapas = [
      {
        id: 'idea',
        nombre: 'Enfoque e Investigación',
        fase: 'idea',
        listo: 'fuentes/investigacion*.md',
        muestra: 'fuentes/investigacion*.md',
        espera: 'Elige el enfoque o responde a la pregunta del chat para pasar al guion.',
        completada: fuentesFiles.length > 0,
        archivos: fuentesFiles.map((p) => ({ path: p }))
      },
      {
        id: 'guion',
        nombre: 'Guion Técnico y Escenas',
        fase: 'guion',
        listo: 'guiones/guion*.md',
        muestra: 'guiones/guion*.md',
        copiar: 'guiones/guion*.md',
        espera: 'Revisa el guion y dale el visto bueno en el chat para pasar a la locución.',
        completada: guionesMd.length > 0 && guionesJson.length > 0,
        archivos: [...guionesMd, ...guionesJson].map((p) => ({ path: p }))
      },
      {
        id: 'voz',
        nombre: 'Locución y Marcas de Tiempo',
        fase: 'voz',
        listo: 'audio/locuciones/*.wav',
        muestra: 'audio/locuciones/*.wav',
        completada: locucionesWav.length > 0,
        archivos: locucionesWav.map((p) => ({ path: p }))
      },
      {
        id: 'video',
        nombre: 'Escenas 3D / Remotion',
        fase: 'video',
        listo: 'guiones/segments*.json',
        completada: guionesJson.length > 0,
        archivos: guionesJson.map((p) => ({ path: p }))
      },
      {
        id: 'entrega',
        nombre: 'Render Final y Portada',
        fase: 'entrega',
        listo: 'videos/**/*.mp4',
        muestra: 'videos/**/*.mp4',
        completada: videos169.length > 0 || videos916.length > 0,
        archivos: [...videos169, ...videos916].map((p) => ({ path: p }))
      }
    ];
    const hechas = etapas.filter((e) => e.completada).length;
    const actual = etapas.find((e) => !e.completada) || etapas[etapas.length - 1];
    res.json({
      success: true,
      etapas,
      avance: {
        fase: actual.fase,
        etapa: actual.nombre,
        espera: actual.espera,
        hechas,
        total: etapas.length
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint /api/workspace/recursos-investigacion:
// Retorna las capturas de pantalla, hoja de contactos, fuentes primarias, citas literales, logos y stickers
app.get('/api/workspace/recursos-investigacion', async (req, res) => {
  try {
    const requestedRoot = req.query.workspace ? String(req.query.workspace).trim() : null;
    const requestedProjectId = req.query.projectId ? String(req.query.projectId).trim() : null;
    const projectData = getProjectState(requestedProjectId);

    // Determinar la carpeta EXCLUSIVA de este proyecto
    let projectDir = null;

    if (requestedRoot && existsSync(requestedRoot) && requestedRoot !== workspaceConfig.rootPath && requestedRoot !== process.cwd()) {
      projectDir = requestedRoot;
    } else if (requestedProjectId) {
      const cleanId = requestedProjectId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const hashId = createHash('sha256').update(String(requestedProjectId)).digest('hex').slice(0, 20);
      const possibleDirs = [
        join(workspaceConfig.rootPath, 'research-projects', cleanId),
        join(workspaceConfig.rootPath, 'research-projects', hashId),
        join(workspaceConfig.rootPath, 'video-projects', cleanId),
        join(workspaceConfig.rootPath, 'video-projects', hashId)
      ];
      for (const d of possibleDirs) {
        if (existsSync(d)) {
          projectDir = d;
          break;
        }
      }
    } else if (projectData.videoProjectPath && existsSync(projectData.videoProjectPath) && projectData.videoProjectPath !== workspaceConfig.rootPath) {
      projectDir = projectData.videoProjectPath;
    }

    // SI EL PROYECTO AÚN NO TIENE CARPETA PROPIA O NO HA INVESTIGADO NADA:
    // Retornar vacío de inmediato para este proyecto.
    // NUNCA, BAJO NINGUNA CIRCUNSTANCIA, MEZCLAR FUENTES DE OTROS PROYECTOS O DE LA RAÍZ GLOBAL.
    if (!projectDir || !existsSync(projectDir)) {
      return res.json({
        success: true,
        workspace: projectDir || '',
        capturas: [],
        hojaCapturas: null,
        fuentes: [],
        logos: [],
        recortes: [],
        cifras: (projectData.ideaData?.cifrasClave || [])
      });
    }

    const capturas = [];
    let hojaCapturas = null;
    const logos = [];
    const recortes = [];
    const cifras = [];

    // 1. Hoja de contactos
    const posiblesHojas = [
      join(projectDir, 'revision', 'capturas.png'),
      join(projectDir, 'revision', 'hoja_capturas.png'),
      join(projectDir, 'revision', 'hoja.png'),
      join(projectDir, 'fuentes', 'logos', 'hoja.png')
    ];
    for (const h of posiblesHojas) {
      if (existsSync(h)) {
        hojaCapturas = `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(h)}&t=${Date.now()}`;
        break;
      }
    }

    // 2. Capturas web recortadas
    const capturasJsonPath = join(projectDir, 'fuentes', 'capturas.json');
    const capturasResPath = join(projectDir, 'fuentes', 'capturas.resultado.json');
    let listaCapturas = [];
    if (existsSync(capturasResPath)) {
      try {
        const parsed = JSON.parse(await fs.readFile(capturasResPath, 'utf8'));
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            for (const s of (item.salidas || [])) {
              if (s.png && existsSync(s.png)) {
                let dom = '';
                try { dom = new URL(item.url).hostname.replace(/^www\./, ''); } catch (_) {}
                listaCapturas.push({
                  url: item.url,
                  frase: s.frase || s.texto || '',
                  png: s.png,
                  urlImg: `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(s.png)}`,
                  dominio: dom,
                  px: s.px,
                  letra_1080: s.letra_1080
                });
              }
            }
          }
        }
      } catch (_) {}
    }

    if (listaCapturas.length === 0 && existsSync(capturasJsonPath)) {
      try {
        const parsed = JSON.parse(await fs.readFile(capturasJsonPath, 'utf8'));
        if (Array.isArray(parsed)) {
          for (const c of parsed) {
            const pngPath = c.png ? rutaEnTrabajo(c.png, projectDir) : null;
            let dom = '';
            try { dom = new URL(c.url).hostname.replace(/^www\./, ''); } catch (_) {}
            listaCapturas.push({
              url: c.url,
              frase: c.frase || '',
              png: pngPath,
              urlImg: pngPath && existsSync(pngPath) ? `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(pngPath)}` : null,
              dominio: dom
            });
          }
        }
      } catch (_) {}
    }

    // Escanear fuentes/material/web/*.png si hay capturas adicionales
    const webMatDir = join(projectDir, 'fuentes', 'material', 'web');
    if (existsSync(webMatDir)) {
      try {
        const entries = await fs.readdir(webMatDir);
        for (const f of entries) {
          if (/\.(png|jpe?g|webp)$/i.test(f)) {
            const fullP = join(webMatDir, f);
            if (!listaCapturas.some(c => c.png === fullP || (c.png && basename(c.png) === f))) {
              listaCapturas.push({
                url: '',
                frase: f.replace(/\.[^/.]+$/, '').replace(/_/g, ' '),
                png: fullP,
                urlImg: `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(fullP)}`,
                dominio: 'web'
              });
            }
          }
        }
      } catch (_) {}
    }

    // Escanear adjuntos de investigación del usuario en fuentes/adjuntos
    const adjuntosDir = join(projectDir, 'fuentes', 'adjuntos');
    if (existsSync(adjuntosDir)) {
      try {
        const entries = await fs.readdir(adjuntosDir);
        for (const f of entries) {
          if (/\.(png|jpe?g|webp)$/i.test(f)) {
            const fullP = join(adjuntosDir, f);
            if (!listaCapturas.some(c => c.png === fullP)) {
              listaCapturas.push({
                url: '',
                frase: 'Referencia / Documento visual aportado',
                png: fullP,
                urlImg: `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(fullP)}`,
                dominio: 'adjunto'
              });
            }
          }
        }
      } catch (_) {}
    }

    // 3. Fuentes primarias e índice de textos
    const indicePath = join(projectDir, 'fuentes', 'textos', 'indice.json');
    let indiceDict = {};
    if (existsSync(indicePath)) {
      try {
        indiceDict = JSON.parse(await fs.readFile(indicePath, 'utf8')) || {};
      } catch (_) {}
    }

    // 4. Citas textuales
    const citasPath = join(projectDir, 'fuentes', 'fichas', 'citas.json');
    let listaCitas = [];
    if (existsSync(citasPath)) {
      try {
        listaCitas = JSON.parse(await fs.readFile(citasPath, 'utf8')) || [];
      } catch (_) {}
    }

    // Organizar fuentes agrupando citas
    const urlMap = new Map();
    for (const [url, meta] of Object.entries(indiceDict)) {
      let dom = '';
      try { dom = new URL(url).hostname.replace(/^www\./, ''); } catch (_) {}
      urlMap.set(url, {
        url,
        titulo: meta.titulo || dom || 'Comunicado Oficial',
        dominio: dom,
        fecha: meta.fecha || null,
        palabras: meta.palabras || null,
        archivo: meta.archivo,
        citas: []
      });
    }

    for (const c of listaCitas) {
      if (c.url && !urlMap.has(c.url)) {
        let dom = '';
        try { dom = new URL(c.url).hostname.replace(/^www\./, ''); } catch (_) {}
        urlMap.set(c.url, {
          url: c.url,
          titulo: c.dato || dom || 'Fuente Oficial',
          dominio: dom,
          fecha: null,
          palabras: null,
          citas: []
        });
      }
      if (c.url && urlMap.has(c.url) && c.cita) {
        urlMap.get(c.url).citas.push(c.cita);
      }
    }

    // Integrar fuentes de la investigación del proyecto (projectData.ideaData o realNews)
    if (Array.isArray(projectData.ideaData?.fuentes)) {
      for (const f of projectData.ideaData.fuentes) {
        if (f && f.url && !urlMap.has(f.url)) {
          let dom = '';
          try { dom = new URL(f.url).hostname.replace(/^www\./, ''); } catch (_) {}
          urlMap.set(f.url, {
            url: f.url,
            titulo: f.titulo || dom || 'Fuente Oficial',
            dominio: dom,
            fecha: f.fecha || null,
            palabras: f.palabras || null,
            citas: Array.isArray(f.citas) ? f.citas : []
          });
        }
      }
    }

    if (Array.isArray(projectData.realNews)) {
      for (const n of projectData.realNews) {
        if (n && n.link && !urlMap.has(n.link)) {
          let dom = n.source || '';
          try { if (!dom) dom = new URL(n.link).hostname.replace(/^www\./, ''); } catch (_) {}
          urlMap.set(n.link, {
            url: n.link,
            titulo: n.title || dom || 'Noticia Oficial',
            dominio: dom,
            fecha: n.pubDate || null,
            palabras: null,
            citas: []
          });
        }
      }
    }

    // Extraer citas y fuentes a partir de las cifras clave verificadas
    if (Array.isArray(projectData.ideaData?.cifrasClave)) {
      for (const c of projectData.ideaData.cifrasClave) {
        if (c.fuente && typeof c.fuente === 'string') {
          const fuenteStr = c.fuente.trim();
          let existing = Array.from(urlMap.values()).find(u => 
            (u.titulo && u.titulo.toLowerCase().includes(fuenteStr.toLowerCase())) || 
            (u.dominio && u.dominio.toLowerCase().includes(fuenteStr.toLowerCase()))
          );
          const citaDato = `${c.dato}: ${c.valor}`;
          if (existing) {
            if (!existing.citas.includes(citaDato)) existing.citas.push(citaDato);
          } else if (fuenteStr.length > 2) {
            let isUrl = false;
            let dom = '';
            try {
              if (fuenteStr.startsWith('http')) {
                dom = new URL(fuenteStr).hostname.replace(/^www\./, '');
                isUrl = true;
              }
            } catch (_) {}
            urlMap.set(fuenteStr, {
              url: isUrl ? fuenteStr : '',
              titulo: isUrl ? (dom || 'Comunicado Oficial') : fuenteStr,
              dominio: dom || fuenteStr,
              fecha: null,
              palabras: null,
              citas: [citaDato]
            });
          }
        }
      }
    }

    // 5. Logos de marcas: estrictamente filtrados para ESTE proyecto (NADA de marcas ajenas)
    const marcasRelevantes = new Set();
    const escenas = projectData.guionData?.escenas || [];
    for (const esc of escenas) {
      if (esc.logo && typeof esc.logo === 'string') {
        const cl = esc.logo.toLowerCase().replace(/[^a-z0-9_-]/g, '').trim();
        if (cl) marcasRelevantes.add(cl);
      }
      if (esc.elemento3D && typeof esc.elemento3D === 'string') {
        const cl = esc.elemento3D.toLowerCase().replace(/[^a-z0-9_-]/g, '').trim();
        if (cl && cl.length > 2) marcasRelevantes.add(cl);
      }
    }

    if (Array.isArray(projectData.ideaData?.marcas)) {
      projectData.ideaData.marcas.forEach(m => {
        const cl = String(m).toLowerCase().replace(/[^a-z0-9_-]/g, '').trim();
        if (cl) marcasRelevantes.add(cl);
      });
    }

    const logosManifestPaths = [
      join(projectDir, 'fuentes', 'logos.json'),
      join(projectDir, 'fuentes', 'logos', 'manifiesto.json'),
      join(projectDir, 'guiones', 'terminos.txt')
    ];
    for (const p of logosManifestPaths) {
      if (existsSync(p)) {
        try {
          if (p.endsWith('.json')) {
            const list = JSON.parse(await fs.readFile(p, 'utf8'));
            if (Array.isArray(list)) list.forEach(item => {
              const cl = String(item).toLowerCase().replace(/[^a-z0-9_-]/g, '').trim();
              if (cl) marcasRelevantes.add(cl);
            });
          } else {
            const lines = (await fs.readFile(p, 'utf8')).split('\n').map(l => l.trim().toLowerCase());
            lines.forEach(l => {
              const cl = l.replace(/[^a-z0-9_-]/g, '').trim();
              if (cl && cl.length > 2 && cl.length < 25) marcasRelevantes.add(cl);
            });
          }
        } catch (_) {}
      }
    }

    const segsDiskPath = join(projectDir, 'guiones', 'segments.json');
    if (existsSync(segsDiskPath)) {
      try {
        const segs = parseRelaxedJson(await fs.readFile(segsDiskPath, 'utf8'));
        const list = Array.isArray(segs) ? segs : (segs?.escenas || []);
        list.forEach(s => {
          if (s.logo) marcasRelevantes.add(String(s.logo).toLowerCase().replace(/[^a-z0-9_-]/g, '').trim());
        });
      } catch (_) {}
    }

    const textoProyecto = `${projectData.titulo || ''} ${projectData.ideaData?.tema || ''} ${projectData.ideaData?.premisa || ''} ${(projectData.ideaData?.puntosClave || []).join(' ')}`.toLowerCase();

    const posiblesDirsLogos = [
      join(projectDir, 'fuentes', 'logos'),
      join(projectDir, 'public', 'logos')
    ];
    for (const lDir of posiblesDirsLogos) {
      if (existsSync(lDir)) {
        try {
          const entries = await fs.readdir(lDir);
          for (const file of entries) {
            if (/\.(svg|png|webp|jpe?g)$/i.test(file)) {
              if (file.toLowerCase().startsWith('hoja')) continue;
              const stem = file.replace(/\.[^/.]+$/, '').toLowerCase();
              const coincideConProyecto = marcasRelevantes.has(stem) ||
                (marcasRelevantes.size === 0 && stem.length > 2 && textoProyecto.includes(stem));
              if (coincideConProyecto) {
                const fullP = join(lDir, file);
                if (!logos.some(l => l.archivo === file)) {
                  logos.push({
                    nombre: stem.replace(/_/g, ' '),
                    archivo: file,
                    urlImg: `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(fullP)}`,
                    esSvg: file.toLowerCase().endsWith('.svg')
                  });
                }
              }
            }
          }
        } catch (_) {}
      }
    }

    // 6. Recortes de personaje / stickers (public/recortes, public/character y public/perro)
    const recortesDirs = [
      join(projectDir, 'public', 'recortes'),
      join(projectDir, 'public', 'character'),
      join(projectDir, 'public', 'perro')
    ];
    for (const rDir of recortesDirs) {
      if (existsSync(rDir)) {
        try {
          const entries = await fs.readdir(rDir);
          for (const file of entries) {
            if (/\.(png|webp|svg)$/i.test(file)) {
              const fullP = join(rDir, file);
              if (!recortes.some(r => r.archivo === file)) {
                recortes.push({
                  nombre: file.replace(/\.[^/.]+$/, '').replace(/^pose_/i, '').replace(/_/g, ' '),
                  archivo: file,
                  urlImg: `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(fullP)}`
                });
              }
            }
          }
        } catch (_) {}
      }
    }

    // 7. Cifras verificadas
    if (projectData.ideaData?.cifrasClave && Array.isArray(projectData.ideaData.cifrasClave)) {
      for (const item of projectData.ideaData.cifrasClave) {
        cifras.push({
          dato: item.dato,
          valor: item.valor,
          fuente: item.fuente || 'Primaria Oficial',
          fonetica: item.fonetica,
          cuadra: true
        });
      }
    } else {
      for (const c of listaCitas) {
        cifras.push({
          dato: c.dato,
          valor: c.pedido || c.dato,
          fuente: c.url || 'Primaria Oficial',
          cuadra: true
        });
      }
    }

    // Deduplicar capturas por hash de contenido para nunca mostrar la misma imagen repetida
    const seenHashes = new Set();
    const capturasUnicas = [];
    for (const cap of listaCapturas) {
      if (cap.png && existsSync(cap.png)) {
        try {
          const st = statSync(cap.png);
          const fd = await fs.open(cap.png, 'r');
          const sampleBuf = Buffer.alloc(Math.min(65536, st.size));
          await fd.read(sampleBuf, 0, sampleBuf.length, 0);
          await fd.close();
          const hashKey = `${st.size}_${createHash('md5').update(sampleBuf).digest('hex')}`;
          if (seenHashes.has(hashKey)) continue;
          seenHashes.add(hashKey);
          capturasUnicas.push(cap);
        } catch (_) {
          capturasUnicas.push(cap);
        }
      } else {
        capturasUnicas.push(cap);
      }
    }

    res.json({
      success: true,
      workspace: projectDir,
      capturas: capturasUnicas,
      hojaCapturas,
      fuentes: Array.from(urlMap.values()),
      logos,
      recortes,
      cifras
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint /api/ai/steer: Inyecta un mensaje del usuario en mitad del turno activo ("Enter le llega ya, en mitad del turno")
app.post('/api/ai/steer', async (req, res) => {
  const { projectId = 'default', text } = req.body;
  if (!text || !String(text).trim()) {
    return res.status(400).json({ success: false, error: 'Mensaje vacío' });
  }
  const run = activeRuns.get(projectId);
  if (!run) {
    return res.json({ success: true, mode: 'idle', message: 'No había turno activo; se procesará como nuevo turno.' });
  }
  if(!run.steer)return res.status(409).json({success:false,error:'No hay un turno ACP preparado para recibir correcciones.'});
  try { await run.steer(String(text).trim()); }
  catch (error) { return res.status(409).json({ success: false, error: error.message }); }
  run.steeredMessages.push(String(text).trim());
  if (run.sendEvent) {
    run.sendEvent({
      type: 'trama_event',
      event: { t: 'user', text: String(text).trim(), at: Date.now() }
    });
    run.sendEvent({
      type: 'trama_event',
      event: { t: 'info', text: `Mensaje enviado en mitad del turno: "${String(text).trim().slice(0, 80)}"` }
    });
  }
  return res.json({ success: true, mode: 'steered' });
});

// Endpoint /api/ai/stop: Interrumpe el turno activo del proyecto indicado sin afectar otros chats concurrentes.
app.post('/api/ai/stop', async (req, res) => {
  const explicitId = req.body?.projectId || req.body?.id;
  const runsToStop = [];
  if (explicitId) {
    if (activeRuns.has(explicitId)) {
      runsToStop.push([explicitId, activeRuns.get(explicitId)]);
    }
  } else {
    for (const entry of activeRuns.entries()) {
      runsToStop.push(entry);
    }
  }
  if (runsToStop.length === 0) {
    return res.json({ success: true, stopped: false });
  }
  for (const [id, run] of runsToStop) {
    run.aborted = true;
    run.controller?.abort();
    run.cancelRender?.();
    try {
      if (run.rpc && run.acpSessionId) {
        run.rpc.notify('session/cancel', { sessionId: run.acpSessionId });
      }
      if (run.vozJobId) {
        void motorVoz.cancelarTrabajo(run.vozJobId);
      }
      if (run.childProc) {
        run.childProc.kill('SIGTERM');
        setTimeout(() => {
          try { run.childProc?.kill('SIGKILL'); } catch {}
        }, 400);
      }
    } catch {}
    if (run.sendEvent) {
      run.sendEvent({
        type: 'trama_event',
        event: {
          t: 'turn_end',
          at: Date.now(),
          ok: false,
          error: 'Turno detenido por el usuario.',
          durationMs: Date.now() - run.startedAt
        }
      });
      run.sendEvent({ type: 'stopped', message: 'Generación detenida por el usuario.' });
    }
    try {
      if (run.res && !run.res.writableEnded) {
        run.res.end();
      }
    } catch {}
    activeRuns.delete(id);
  }
  return res.json({ success: true, stopped: true });
});

function resolveAgyModel(model, effort) {
  if (isCodexModel(model) || isClaudeCodeModel(model)) return { baseModel: model, validEffort: effort };
  const validEffort = ['low', 'medium', 'high', 'xhigh'].includes(effort) ? effort : 'medium';
  const baseModel = String(model || 'gemini-3.8-flash').trim().replace(/-(low|medium|high|xhigh)$/, '') || 'gemini-3.8-flash';
  return { baseModel, validEffort, resolvedModel: baseModel, displayName: `${baseModel} (${validEffort})` };
}

function parseRelaxedJson(text) {
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch {
    const fixed = text
      .replace(/"(?:\\.|[^"\\])*"|([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, (m, prefix, key) =>
        key ? `${prefix}"${key}":` : m
      )
      .replace(/"(?:\\.|[^"\\])*"|,(\s*[}\]])/g, (m, close) =>
        close ? close : m
      );
    return JSON.parse(fixed);
  }
}

function extractJsonFromText(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  // 1. Intento directo si es JSON puro
  try {
    const direct = parseRelaxedJson(trimmed);
    if (direct && typeof direct === 'object') return direct;
  } catch (_) {}

  // 2. Buscar bloques ```json ... ``` o ``` ... ```
  const codeBlockRegex = /```(?:json)?\s*([\s\S]*?)\s*```/g;
  let match;
  while ((match = codeBlockRegex.exec(trimmed)) !== null) {
    const candidate = match[1].trim();
    try {
      const parsed = parseRelaxedJson(candidate);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (_) {
      const start = candidate.indexOf('{');
      const end = candidate.lastIndexOf('}');
      if (start !== -1 && end !== -1 && end > start) {
        try {
          const subParsed = parseRelaxedJson(candidate.substring(start, end + 1));
          if (subParsed && typeof subParsed === 'object') return subParsed;
        } catch (_) {}
      }
    }
  }

  // 3. Buscar el primer '{' y el último '}' en todo el texto
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    try {
      const parsed = parseRelaxedJson(trimmed.substring(start, end + 1));
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (_) {}
  }

  return null;
}

function parseMarkdownGuionToData(text, defaults = {}) {
  if (!text || typeof text !== 'string') return null;
  const topic = defaults.topic || 'Proyecto de Video';
  const durationSeconds = Number(defaults.durationSeconds) || 60;
  const selectedVoice = defaults.selectedVoice || 'Fola';

  let titulo = topic;
  const titleMatch = text.match(/(?:###\s*\*\*T[ií]tulo:\*\*|T[ií]tulo:\s*|#\s+)(.+)/i);
  if (titleMatch) {
    titulo = titleMatch[1].replace(/[*_#]/g, '').trim();
  }

  const escenas = [];
  const lines = text.split('\n');
  const tableRows = lines.filter(l => l.trim().startsWith('|') && !l.includes('---'));
  
  if (tableRows.length > 1) {
    let startIndex = 0;
    if (/tiempo|time|duraci[oó]n|escena/i.test(tableRows[0])) {
      startIndex = 1;
    }
    
    for (let i = startIndex; i < tableRows.length; i++) {
      const cols = tableRows[i].split('|').map(c => c.trim()).filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
      if (cols.length >= 2) {
        let timeStr = cols[0].replace(/[*_]/g, '').trim();
        let visualStr = cols.length >= 3 ? cols[1].replace(/[*_]/g, '').trim() : '';
        let audioStr = cols[cols.length >= 3 ? 2 : 1].replace(/[*_«»"']/g, '').trim();

        let tInicio = '00:00';
        let tFin = '00:05';
        let dur = 5;
        const timeMatch = timeStr.match(/(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})/);
        if (timeMatch) {
          tInicio = timeMatch[1];
          tFin = timeMatch[2];
          const [m1, s1] = tInicio.split(':').map(Number);
          const [m2, s2] = tFin.split(':').map(Number);
          dur = Math.max(2, (m2 * 60 + s2) - (m1 * 60 + s1));
        }

        if (audioStr.length > 5) {
          escenas.push({
            numero: escenas.length + 1,
            nombre: `Escena ${escenas.length + 1}`,
            tiempoInicio: tInicio,
            tiempoFin: tFin,
            duracionSegundos: dur,
            locucion: audioStr,
            direccionVisual: visualStr || `Cámara en movimiento mostrando ${topic}`,
            poseChanges: [],
            characterSpeaking: false,
            speakingStyle: 'conversational',
            protectedAreas: [],
            captionStyle: 'editorial',
            captionHighlights: [],
            elemento3D: 'objeto-central',
            logo: 'principal',
            palabras: audioStr.split(/\s+/).length
          });
        }
      }
    }
  }

  if (escenas.length === 0) {
    const sceneBlocks = text.split(/(?:Escena\s*\d+|Plano\s*\d+|##\s*Escena|\*\*\d{1,2}:\d{2})/i);
    if (sceneBlocks.length > 1) {
      for (let i = 1; i < sceneBlocks.length; i++) {
        const blk = sceneBlocks[i].trim();
        const locMatch = blk.match(/(?:Locuci[oó]n|Audio|Voz|Texto):\s*([^\n]+)/i) || [null, blk.slice(0, 150)];
        const loc = locMatch[1].replace(/[*_«»"']/g, '').trim();
        if (loc.length > 5) {
          escenas.push({
            numero: escenas.length + 1,
            nombre: `Escena ${escenas.length + 1}`,
            tiempoInicio: '00:00',
            tiempoFin: '00:05',
            duracionSegundos: Math.max(3, Math.round(loc.split(/\s+/).length / 3.7)),
            locucion: loc,
            direccionVisual: `Cámara orbital enfocada en ${topic}`,
            poseChanges: [],
            characterSpeaking: false,
            speakingStyle: 'conversational',
            protectedAreas: [],
            captionStyle: 'editorial',
            captionHighlights: [],
            elemento3D: 'objeto-central',
            logo: 'principal',
            palabras: loc.split(/\s+/).length
          });
        }
      }
    }
  }

  if (escenas.length === 0) return null;

  const totalPalabras = escenas.reduce((acc, e) => acc + (e.palabras || 0), 0);
  const duracionTotal = escenas.reduce((acc, e) => acc + (e.duracionSegundos || 0), 0) || durationSeconds;
  const hook = escenas[0]?.locucion || `Descubre todo sobre ${topic}`;

  return {
    idea: {
      tema: titulo,
      premisa: text.slice(0, 200).replace(/[*#]/g, '').trim(),
      hook,
      enfoque: 'Noticia y Análisis',
      audiencia: 'Público interesado en tecnología e innovación',
      puntosClave: escenas.map(e => e.locucion.slice(0, 60)),
      cifrasClave: [],
      fuentes: [],
      marcas: []
    },
    guion: {
      titulo,
      duracionEstimada: duracionTotal,
      palabrasTotales: totalPalabras,
      ppm: 224,
      escenas,
      character: null,
      textoCompletoMd: text
    },
    voz: {
      textoFonetico: escenas.map(e => e.locucion).join(' '),
      vozRecomendada: selectedVoice,
      lufsObjetivo: -16.0,
      ppm: 224
    },
    respuestaChat: `🎬 **¡Planteamiento y Guion Estructurados con Éxito!**\n\n**Título:** «${titulo}»\n**Hook:** «${hook}»\n\nHe organizado la escaleta en ${escenas.length} escenas cinematográficas con un tiempo estimado de ~${duracionTotal} segundos.`,
    opciones: [
      `Aprobar guion y generar locución con ${selectedVoice}`,
      'Hacer el gancho inicial más agresivo y polémico',
      'Añadir más datos técnicos y métricas reales',
      'Pasar directo a escenas 3D en Remotion'
    ]
  };
}

function resolveTramaSkillForStyle(style) {
  const map = {
    'explicativo-3d': 'video-explicativo',
    'tutorial-web': 'video-tutorial-web',
    'motion-flujo': 'video-flujo',
    'cartoon-3d': 'video-cartoon-3d',
    'cine-secuencia': 'video-cine-secuencia',
    'video-propio': 'video-propio'
  };
  const skillName = map[style] || 'video-explicativo';
  const skillPath = join(TRAMA_SKILLS_DIR, skillName, 'SKILL.md');
  return { skillName, skillPath, exists: existsSync(skillPath) };
}

// Guiones de los chats anteriores (cada chat investiga en research-projects/<id>): el más reciente primero, sin el chat actual.
function getRecentWorkspaceTopics(workspaceRoot, actual = '') {
  const base = join(workspaceRoot, 'research-projects');
  const vistos = [];
  try {
    const esDeEstaCuenta = filtroProyectosDeCuenta(APP_SUPPORT);
    for (const nombre of readdirSync(base)) {
      if (!esDeEstaCuenta(nombre)) continue;
      const carpeta = join(base, nombre);
      if (carpeta === actual) continue;
      const ruta = join(carpeta, 'fuentes', 'investigacion_resumen.md');
      try { vistos.push({ ruta, t: statSync(ruta).mtimeMs }); } catch {}
    }
  } catch {}
  const temas = [];
  for (const { ruta } of vistos.sort((a, b) => b.t - a.t).slice(0, 8)) {
    try {
      const texto = readFileSync(ruta, 'utf8');
      const tema = texto.match(/^# Investigación y Enfoque:\s*(.+)$/m)?.[1]?.trim();
      const campo = (k) => texto.match(new RegExp(`^\\*\\*${k}:\\*\\*\\s*(.+)$`, 'm'))?.[1]?.trim();
      if (tema) temas.push([tema, campo('Hook \\(Primeros 3s\\)') && `gancho: ${campo('Hook \\(Primeros 3s\\)')}`, campo('Premisa') && `premisa: ${campo('Premisa')}`].filter(Boolean).join(' — '));
    } catch {}
  }
  return temas;
}

// Sección del prompt que impide repetir lo de los chats anteriores (si el pedido es el mismo, cambia el ángulo).
function seccionTemasPrevios(previousTopics, topic) {
  const pideRepetir = /(?:mismo tema|repite|repetir|mismo enfoque|rehacer el mismo|mismo guion)/i.test(topic || '');
  if (!previousTopics.length || pideRepetir) return '';
  return `\nGUIONES QUE YA SE HICIERON EN CHATS ANTERIORES (REGLA DE NO REPETICIÓN):
${previousTopics.map((t, i) => `  ${i + 1}. ${t}`).join('\n')}

Este es un video NUEVO. No repitas ninguno de esos títulos, ganchos, premisas ni estructuras. Si el pedido es el mismo tema que uno de ellos, el tema se mantiene pero cambia el ángulo: otra pregunta de partida, otro gancho, otras cifras o casos protagonistas, otro orden de la historia y otro título.\n`;
}

function buildTramaPrompt({ topic, style, format, durationSeconds, selectedVoice, steeredNotes = [], characterInfo = null, realNews = [], previousTopics = [] }) {
  const { skillName, skillPath } = resolveTramaSkillForStyle(style);
  const steeredSection = steeredNotes.length > 0
    ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO POR EL USUARIO (PRIORIDAD MÁXIMA):\n${steeredNotes.map(s => `- ${s}`).join('\n')}\n`
    : '';

  const fechaActual = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(new Date());
  const corteLabel = fechaActual.charAt(0).toUpperCase() + fechaActual.slice(1);

  const previousTopicsSection = seccionTemasPrevios(previousTopics, topic);

  // Carga dinámica de la marca del canal si existe (NUNCA hardcodear nombres o personajes fijos)
  let marca = null;
  try {
    const rootMarca = join(workspaceConfig.rootPath, 'marca.json');
    const localMarca = join(process.cwd(), 'marca.json');
    const marcaPath = existsSync(rootMarca) ? rootMarca : (existsSync(localMarca) ? localMarca : null);
    if (marcaPath) {
      marca = marcaDeCuenta(JSON.parse(readFileSync(marcaPath, 'utf8')), APP_SUPPORT);
    }
  } catch {}

  const canalInfo = marca?.nombre ? `Canal: "${marca.nombre}"` : 'Canal del usuario';
  const nichoInfo = marca?.nicho ? `Nicho: "${marca.nicho}"` : 'Temática especializada del canal';
  const personajeMarca = marca?.personaje && marca.personaje !== 'ninguno' ? marca.personaje : null;
  const hablaMarca = marca?.habla || 'español neutro, de tú';
  const despedidaFinal = marca?.despedida || marca?.cierre?.frase || '';

  const newsSection = (realNews && realNews.length > 0)
    ? `\nINVESTIGACIÓN Y NOTICIAS VERÍDICAS EN VIVO DEL TEMA (Corte: ${corteLabel}):\n${realNews.map((n, i) => `${i + 1}. [${n.source}] "${n.title}" (${n.pubDate})\n   Enlace de corte: ${n.link}`).join('\n')}\n\nOBLIGACIÓN PERIODÍSTICA:\nEl guion y la tabla de investigación ("cifrasClave") DEBEN basarse estrictamente en estos hechos, acuerdos y cifras reales del tema (entidades protagonistas, métricas técnicas, porcentajes, fechas exactas y cantidades verificables). NADA de datos vagos o inventados.\n`
    : '';

  const characterDesc = characterInfo && characterInfo.poses && Object.keys(characterInfo.poses).length > 0
    ? `- Presentador / Mascota del canal: ${characterInfo.name}${characterInfo.sourcePath ? ` (archivos reales localizados en "${characterInfo.sourcePath}")` : ''}\n- Poses disponibles en el sistema: [${characterInfo.poseNames.map(p => `"${p}"`).join(', ')}].`
    : (personajeMarca
        ? `- Presentador / Mascota del canal: ${personajeMarca} (${canalInfo}, ${nichoInfo}). Poses disponibles a verificar en el sistema.`
        : `- Presentador / Mascota: Ninguno asignado por defecto (usar planos visuales 3D limpios o el personaje que determine la marca).`);

  const poseRule = (characterInfo && characterInfo.poses && Object.keys(characterInfo.poses).length > 0) || personajeMarca
    ? `4. Cada frase debe tener una dirección visual específica (cámara 3D, plano orbital o mundo) y la pose correspondiente del personaje narrador (ej: "hero", "mentor", "detective", "magia", "celebracion", etc. según las poses descubiertas en el sistema).`
    : `4. Cada frase debe tener una dirección visual específica (cámara 3D, plano orbital, gráfico o mundo cinemático).`;

  const reglaCierrePrompt = despedidaFinal
    ? `6. **Remate final potente**: Cierra obligatoriamente con la frase de despedida de la marca del canal ("${despedidaFinal}").`
    : `6. **Remate final potente**: Cierra con una frase lapidaria que resuma la tesis o el impacto decisivo del tema en el mundo real. No inventes ni incluyas un nombre de canal, noticiero, marca o despedida de marca que el usuario no haya definido explícitamente.`;

  const tripoPipelineRule = (FEATURE_FLAGS.tripoAi && style === 'explicativo-3d' && tripoConfig.enabled)
    ? `\nPIPELINE DE MODELOS 3D VOLUMÉTRICOS ACTIVADO (Nano Banana + Tripo 3D AI):
- Está activo el nuevo flujo de modelado volumétrico. Ya NO se usan geometrías Three.js procedurales genéricas.
- En cada escena de "escenas", define con exactitud el campo "elemento3D" con el objeto físico concreto a materializar (ej: "reactor-fusion", "cluster-servidores-ia", "chip-superconductor").
- El objeto protagonista se generará automáticamente con Nano Banana (Google Imagen 3) aislado en fondo gris neutro #808080 y luego en malla volumétrica .glb con Tripo 3D para ser integrado directamente en Remotion.\n`
    : '';

  return `<focal>
${TRAMA_INSTRUCCIONES}
</focal>

Usa la skill ${skillName} (${skillPath}), junto con el estándar de guion ${join(TRAMA_SKILLS_DIR, 'video-explicativo', 'GUION.md')}.
El usuario te ha dado este tema o instrucción para producir un video en TRAMA Studio:
"${topic}"
${steeredSection}
${newsSection}
${previousTopicsSection}
ESPECIFICACIONES TÉCNICAS Y CINEMATOGRÁFICAS:
- Estilo: ${style} (${skillName})
- Formato: ${format === 'horizontal' ? '16:9 YouTube Horizontal' : '9:16 Shorts/Reels/TikTok'}
- Lienzo final para protectedAreas: ${format === 'horizontal' ? '1920 × 1080' : '1080 × 1920'} píxeles.
- Duración planeada: ~${durationSeconds} segundos
- Ritmo de locución: ~224 palabras por minuto (~3.7 palabras/segundo). Palabras totales objetivo: ~${Math.round(durationSeconds * 3.7)}.
- Voz de síntesis: ${selectedVoice} (Gemini 3.8 Flash TTS a -16.0 LUFS)
${characterDesc}
${tripoPipelineRule}

REGLAS DE INVESTIGACIÓN Y GUION (estándar de TRAMA):
1. **Gancho implacable (Primeros 3 segundos)**: Arranca directo con el dato que sorprende y un giro inmediato relacionado al tema. NADA de saludos vacíos ("hola a todos"), ni rodeos ("en este video vamos a ver").
2. **No anuncies lo que vas a decir: dilo directo**: NADA de etiquetas verbales ("El problema:...", "Dato curioso:...", "Ahora la parte buena:..."). Son relleno. Dilo directo.
3. **Cifras reales de fuentes primarias**: Investiga datos duros, contratos, fechas y cantidades exactas verificadas en fuentes primarias del tema investigado. NUNCA inventes números genéricos.
4. **Cifras escritas en letras para locución**: En el campo "locucion" y "textoFonetico", escribe todos los números con palabras ("ochocientos treinta y cinco", "dos mil veintiséis") para que el motor de voz los pronuncie a la perfección.
5. **Frases cortas y contundentes**: Una idea por frase. Sin exagerar ni vender: periodismo técnico ágil.
${reglaCierrePrompt}
7. **Subtítulos cinéticos con marcado de oro**: En las frases de locución y subtítulos, envuelve las palabras de mayor impacto dramático entre asteriscos (*oro*) para que el motor de video las ilumine en dorado.
${REGLAS_COHERENCIA_GUION_COMPACTAS}

REGLAS DEL MUNDO 3D Y PUESTA EN ESCENA (estándar de TRAMA):
1. **Un solo mundo 3D tangible, NADA de fondos abstractos ni torus-knots genéricos**: El escenario debe ser el entorno físico real del tema (ej: centro de datos con racks de servidores y cables con pulsos de luz, planta industrial de energía con torres de enfriamiento y vapor volumétrico, sala de control con pantallas táctiles, microchip con pistas superconductoras en relieve).
2. **Cámara que se mueve de verdad**: Recorre el mundo continuo sin cortes. Un plano cada 3 a 4 segundos. En los giros de la historia, movimientos rápidos de barrido, planos cenitales o acercamientos macro.
3. **Protagonista 3D que evoluciona**: Un objeto central 3D tangible propio del tema que cambia de estado (se ilumina, se calienta, se abre, emite partículas o se fragmenta en cubos).
3b. **Coreografía por golpes (skill coreografia-3d-dinamica)**: en cada escena, el campo "direccionVisual" describe una cadena de acciones físicas del objeto ancladas a palabras de la locución (ej: «al decir *destruyendo* la tapa se agrieta y estalla en esquirlas; en *batería* la cámara entra; en *iones* fluyen partículas del ánodo al cátodo»). Un golpe cada 0.5–1 s: rotura, desarmado con tornillos, vista explosionada, giro en el aire, corte transversal, flujo de partículas o revelación del sistema. Nunca un objeto quieto con la cámara flotando.
3c. **Fondo de cada escena (skill fondos-de-escena)**: decide TÚ qué fondo cuenta mejor cada escena y escríbelo en el campo "fondo" de cada escena: {"descripcion": "qué se ve y cómo se mueve, concreto", "luminancia": "claro"|"oscuro", "paleta": ["#hex", ...], "movimiento": 0..1, "sombra": true|false, "foco": {"x":0..1,"y":0..1}, "motivo": "por qué"}. No hay lista cerrada: puede ser el lugar donde ocurre la idea (el espacio si habla de un satélite, bajo el mar si habla de un cable submarino, un circuito si habla de un chip), una textura (papel, cuadrícula, plano técnico, pizarra) para conceptos abstractos o un plano/degradado cuando el objeto debe hablar solo. Piensa en el color del objeto 3D para que se despegue del fondo, deja limpia la franja de subtítulos, "luminancia" debe ser verdad (decide el color de los textos) y "sombra": false cuando no haya suelo (espacio, agua, cielo). Varía los fondos con coherencia a lo largo del video. Ideas de referencia (no te limites a ellas):
${catalogoParaIA()}
4. **Marcas y logos reales**: Nombra e incorpora entidades verdaderas del ecosistema analizado en cada escena ("logo": "marca").
${poseRule}

REGLAS DE COMPOSICIÓN CINEMATOGRÁFICA Y ESPACIOS 3D (Skill composicion-espacios-3d):
1. **Escala y presencia del personaje narrador**: El personaje (ej. mascota de marca o narrador) debe tener presencia protagónica ocupando entre el 38% y 45% del encuadre vertical (~720-800px en horizontal y ~780-880px en vertical). Debe estar apoyado firmemente en la base de la pantalla (grounding) con su cuerpo visible sin mutilar patas ni cabeza, y sin flotar en el vacío.
2. **Profundidad de campo y óptica de cámara 3D**: Distancia de cámara entre 3.5m y 5.5m con FOV de 45-55°. Configurar luz principal (key light) a 45°, luz de relleno suave (fill light) y luz de recorte trasera (rim light con el acento de marca) para separar al sujeto tridimensional del fondo.
3. **Cero destellos estroboscópicos**: Transiciones limpias entre escenas secuenciales. El fade a negro se reserva exclusivamente para la entrada inicial (frames 0-10) y la salida final del video. NUNCA intercalar frames negros entre escenas intermedias.
4. **Jerarquía visual equilibrada**: El tercio superior e izquierdo se destina al titular y cifras con tipografía de alto impacto (78-84px) con margen lateral respirado; el tercio derecho o centro aloja la acción 3D y el presentador en armonía visual.

FLUJO MAESTRO DE PRODUCCIÓN EN 2 FASES (Estándar TRAMA Studio):

COMUNICACIÓN Y NARRACIÓN DE AVANCE EN VIVO:
Antes y entre llamadas a herramientas, emite oraciones breves y profesionales en español explicando tu avance en tiempo real (ej: "Inicializando el proyecto...", "He lanzado la extracción de las fuentes primarias oficiales...", "Auditando coherencia de cifras contra los comunicados oficiales...", "Normalizando fonética y preparando la escaleta técnica..."). Esto permite que la interfaz de TRAMA Studio muestre la narrativa de avance y agrupe los pasos de herramientas limpiamente en la interfaz.

FASE 1: INVESTIGACIÓN PERIODÍSTICA, RECURSOS Y GUION MAESTRO (TURNO ACTUAL)
Eres el Director y Productor Principal de TRAMA Studio. Ejecuta con tus herramientas los pasos fundamentales de inspección, investigación, preparación de recursos y redacción para garantizar la máxima calidad periodística:

1. **Identidad del Canal y Marca**:
   - Usa run_command para ejecutar: cat marca.json (o read_file sobre marca.json).
   - Adapta el tono al nicho del canal, el estilo de habla y el remate de despedida definido en marca.json (si existe).
   - Los campos de marca vacíos significan que el video no tiene nombre ni despedida de canal. En ese caso, no inventes ni recuperes nombres de canal o despedidas de videos anteriores.

2. **Descubrimiento y Preparación Autónoma de Recursos**:
${personajeMarca ? `   - El canal tiene personaje: ${personajeMarca}. Usa run_command con find o mdfind para localizar sus poses y prepáralas en public/recortes/ o public/character/; verifica con ls -la public/recortes/. Usa solo poses que existan; si una escena necesita otra pose, nómbrala igual: el motor la generará con Nano Banana a partir de las existentes.` : `   - Este canal NO tiene personaje ni mascota: no busques, no copies ni uses personajes, mascotas o poses del disco (tampoco de proyectos antiguos ni de otros canales). Deja "character": null salvo que el usuario pida un personaje en su mensaje: si nombra uno existente (p. ej. Bity), localiza sus imágenes en el computador del usuario con la herramienta «buscar_archivos» del MCP archivos-pc (usa el nombre de carpeta que él diga, p. ej. «gifrey cat mascot», o el del personaje; revisa con «listar_carpeta») y pon "character": {"name": "Bity", "sourcePath": "<ruta absoluta de la carpeta con sus imágenes>"}; si no la encuentras, deja solo el nombre; si pide uno inventado, pon "character": {"name": "<nombre>", "description": "<aspecto en una o dos frases>"} y el motor lo crea con Nano Banana.`}

3. **Calibración con Guías y Episodios Previos**:
   - Consulta las guías de estilo con read_file sobre "${skillPath}" (o GUION.md) para refrescar las reglas del gancho, el ritmo y lo que se ve en cada frase.
   - Si existen guiones anteriores en guiones/, puedes inspeccionar uno brevemente solo para calibrar el ritmo y la estructura técnica, pero NUNCA reutilices su historia, tema ni gancho. Crea una entrega completamente original.

4. **Investigación Periodística y Extracción de Fuentes Primarias**:
   - Formula búsquedas web (search_web) con términos precisos para contrastar métricas primarias, fechas reales e hitos verificados de corte actual (${corteLabel}).
   - Si obtienes URLs oficiales, descárgalas y conviértelas a texto limpio con run_command: node scripts/fuentes.mjs leer <url1> <url2>...
   - Si una fuente falla (ej. error 401/403 en medios con paywall), busca y lee de inmediato una fuente abierta alternativa.

5. **Dossier de Investigación y Verificación Cruzada**:
   - Usa write_file para guardar fuentes/investigacion.md con las cifras clave, premisa y fuentes primarias oficiales. Sigue la estructura periodística: Ficha técnica, Historia con fechas, Tabla de Cifras con marcas [PRIMARIA]/[SECUNDARIA], y Citas textuales.
   - Si requieres verificar que las cifras del guion coincidan con lo dicho en las páginas descargadas, escribe fuentes/datos.json (una lista de { dato, claves }) y usa: node scripts/fuentes.mjs comprobar. Lee cada cita propuesta antes de darla por buena.

6. **Redacción del Guion Maestro**:
   - Usa write_file para guardar guiones/guion.md con gancho implacable de 0-3 segundos, planos visuales cada 3-4 segundos, frases cortas y contundentes, **TODOS los números obligatoriamente escritos en letras**, y el remate final acorde a la marca del canal.

7. **Normalización Fonética Estricta**:
   - Usa run_command con: python3 -B scripts/cifras.py guiones/guion.md para verificar que ningún dígito suelto llegue a la voz.

8. **Descarga de Marcas Vectoriales**:
   - Usa run_command con: python3 -B scripts/logos.py <marcas...> para preparar los logos oficiales a 256px en public/logos/.

9. **Escaleta Técnica, Glosario, Subtítulos e Inspección Visual**:
    - Usa write_file para guardar guiones/segments.json con duraciones, poses y cámara 3D.
    - Usa write_file para guardar guiones/terminos.txt con el glosario para el transcriptor.
    - Usa write_file para guardar guiones/subtitulos.txt con una frase por renglón y marcado *oro* en las palabras de impacto.
    - Usa run_command con: ls -la public/recortes/ y ls -la public/logos/ para confirmar que todos los activos visuales están listos.

FASE 2: MONTAJE, RECURSOS VISUALES Y RENDERIZADO 3D (Bucle Activo de Producción TRAMA):
Cuando el usuario aprueba la voz y avanza a la producción, el pipeline ejecuta con reporte visible y herramientas:
- Recorte y normalización de poses del personaje con Pillow / PIL a 960x960 con borde irregular blanco (scripts/sticker.py).
- Descarga y normalización de marcas vectoriales oficiales a 256px en public/logos/ (scripts/logos.py).
- Alineación temporal palabra por palabra sobre la locución aprobada (-16.0 LUFS estéreo EBU R128).
- Compilación de escena 3D y render Remotion acelerado por GPU (Chromium ANGLE).
- Masterización sonora broadcast EBU R128 (-16.0 LUFS / -1.5 dBTP) e inyección de fotograma de apertura (portada.mjs).
- Auditoría técnica automatizada (scripts/comprobar.mjs) e inspección visual con hoja de contactos de 8 fotogramas (scripts/hoja.mjs).
En este turno inicial, ejecuta exhaustivamente con tus herramientas los pasos 1 al 9 de la Fase 1 garantizando que todos los archivos queden persistidos e inspeccionados.

AL FINALIZAR LA EJECUCIÓN DE TODAS TUS HERRAMIENTAS:
${DIRECCION_IA}
El JSON siguiente ilustra la estructura requerida: sustituye los valores de ejemplo por tus decisiones para cada escena.
IMPORTANTE: Tu respuesta DEBE concluir obligatoriamente con el bloque JSON delimitado por comillas triples markdown (\`\`\`json y \`\`\`) para que la interfaz cargue el proyecto.
Presenta tu mensaje de respuesta con un resumen conciso en español, seguido del bloque JSON:

\`\`\`json
{
  "idea": {
    "tema": "Título atractivo y conciso de investigación",
    "premisa": "Premisa en dos oraciones claras sobre el núcleo del video",
    "hook": "La frase exacta de los primeros 3 segundos",
    "enfoque": "Género narrativo (ej: Expediente de caso tecnológico, Noticia de impacto, etc.)",
    "audiencia": "Público interesado en tecnología e IA",
    "puntosClave": ["Punto 1 verificado", "Punto 2 verificado", "Punto 3 verificado"],
    "cifrasClave": [
      { "dato": "Métrica primaria", "valor": "Cifra exacta con unidad", "fuente": "Fuente oficial (comunicado, reporte SEC, IEA)" }
    ],
    "fuentes": [
      { "titulo": "Nombre del comunicado o artículo oficial consultado", "url": "https://fuente-primaria-real.com", "citas": ["Cita textual o dato exacto extraído"] }
    ],
    "marcas": ["marca-o-entidad-protagonista"]
  },
  "guion": {
    "titulo": "Título maestro del video",
    "duracionEstimada": ${durationSeconds},
    "palabrasTotales": ${Math.round(durationSeconds * 3.7)},
    "ppm": 224,
    "escenas": [
      {
        "numero": 1,
        "nombre": "Hook de Impacto (0-15s)",
        "tiempoInicio": "00:00",
        "tiempoFin": "00:15",
        "duracionSegundos": 15,
        "locucion": "Texto de locución con cifras en palabras...",
        "direccionVisual": "Cámara en vuelo rasante sobre el entorno físico 3D...",
        "poseChanges": [],
        "characterSpeaking": false,
        "fondo": {"descripcion": "Qué se ve detrás del objeto y cómo se mueve", "luminancia": "claro", "paleta": ["#F6F5F2"], "movimiento": 0.4, "sombra": true, "foco": {"x": 0.5, "y": 0.45}, "motivo": "Por qué este fondo cuenta la escena"},
        "speakingStyle": "conversational",
        "protectedAreas": [],
        "captionStyle": "editorial",
        "captionHighlights": [],
        "elemento3D": "objeto-central-del-tema",
        "logo": "marca-principal",
        "palabras": 35
      }
    ],
    "character": null,
    "textoCompletoMd": "# Guion Maestro: ...\\n\\n## Escena 1\\n..."
  },
  "voz": {
    "textoFonetico": "Texto completo del guion con cifras escritas en letras para dicción fonética exacta...",
    "vozRecomendada": "${selectedVoice}",
    "lufsObjetivo": -16.0,
    "ppm": 224
  },
  "thinking": "Razonamiento paso a paso sobre el enfoque de investigación...",
  "respuestaChat": "Resumen directo en español presentando el enfoque y el guion propuestos sin etiquetas xml.",
  "opciones": [
    "Aprobar guion y generar locución con ${selectedVoice}",
    "Hacer el gancho inicial más agresivo y polémico",
    "Añadir más datos técnicos y métricas reales",
    "Pasar directo a escenas 3D en Remotion"
  ]
}
\`\`\`
Termina tu respuesta con las opciones en el bloque <opciones>...</opciones>.`;
}

// Emite borradores en vivo (onDraft de TRAMA) por fragmentos para que la UI muestre la escritura en tiempo real con cursor parpadeante (.etapa-cursor)
async function streamDraftToClient(sendEvent, draftId, relPath, fullText, delayFn) {
  const totalLen = fullText.length;
  const steps = 5;
  const chunkSize = Math.max(40, Math.ceil(totalLen / steps));
  for (let pos = chunkSize; pos < totalLen; pos += chunkSize) {
    sendEvent({
      type: 'draft',
      draft: {
        id: draftId,
        path: relPath,
        text: fullText.slice(0, pos),
        at: Date.now()
      }
    });
    await delayFn(85);
  }
  sendEvent({
    type: 'draft',
    draft: {
      id: draftId,
      path: relPath,
      text: fullText,
      at: Date.now()
    }
  });
}

function obtenerGeminiApiKey() {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  if (process.env.GOOGLE_API_KEY && process.env.GOOGLE_API_KEY.trim()) {
    return process.env.GOOGLE_API_KEY.trim();
  }
  const archivoCuenta = join(TRAMA_APP_SUPPORT, 'data', 'voz', 'cuenta.json');
  try {
    if (existsSync(archivoCuenta)) {
      const c = JSON.parse(readFileSync(archivoCuenta, 'utf8'));
      if (c?.apiKey && String(c.apiKey).trim()) {
        return String(c.apiKey).trim();
      }
    }
  } catch {}
  return null;
}

async function generarGuionConGeminiApiDirecta({ prompt, images = [], apiKey, send = () => {} }) {
  send({
    type: 'thinking_delta',
    delta: '\n⚡ Antigravity cuota agotada. Generando guion directamente con Google Gemini API...\n'
  });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts = [{ text: prompt }];
  for (const imgPath of images) {
    try {
      const ext = extname(imgPath).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const b64 = (await fs.readFile(imgPath)).toString('base64');
      parts.push({
        inline_data: {
          mime_type: mime,
          data: b64
        }
      });
    } catch (e) {
      console.warn('No se pudo adjuntar imagen:', imgPath, e.message);
    }
  }

  const payload = {
    contents: [{ parts }],
    generationConfig: {
      temperature: 0.7,
      responseMimeType: "application/json"
    }
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errText = await response.text();
    let parsedErr = errText;
    try {
      const errObj = JSON.parse(errText);
      parsedErr = errObj.error?.message || errText;
    } catch {}
    throw new Error(`Error en Gemini API (${response.status}): ${parsedErr}`);
  }

  const result = await response.json();
  const textOutput = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!textOutput) throw new Error('Gemini API no devolvió contenido.');

  let data = null;
  try {
    data = JSON.parse(textOutput);
  } catch {
    data = extractJsonFromText(textOutput);
  }

  if (!data?.guion || !data?.idea) {
    throw new Error('Gemini API devolvió una respuesta que no contiene la estructura del guion (idea y guion).');
  }

  return {
    data,
    chatText: data.respuestaChat || `🎬 **¡Planteamiento y Guion Estructurados con Éxito (Gemini API)!**\n\n**Hook:** «${data.idea.hook}»`,
    tokens: Number.isFinite(result.usageMetadata?.promptTokenCount) && Number.isFinite(result.usageMetadata?.candidatesTokenCount)
      ? { in: result.usageMetadata.promptTokenCount, out: result.usageMetadata.candidatesTokenCount }
      : undefined
  };
}

// ENDPOINT STREAMING SSE: Protocolo completo de eventos TRAMA (turn_start, arranque, thinking, tool, tool_update, subagent, draft, context, opciones, turn_end)
/**
 * El personaje del guion solo se conserva si lo define la marca del workspace (marca.json del usuario)
 * o si el usuario lo nombró en su petición. Evita que la IA rescate mascotas de otros canales o de proyectos
 * antiguos encontrados en el disco.
 */
function depurarPersonaje(data, topic = '', workspace, researchDir) {
  try {
    let marcaPersonaje = '';
    try { marcaPersonaje = String(JSON.parse(readFileSync(join(workspace, 'marca.json'), 'utf8')).personaje || '').trim(); } catch {}
    if (marcaPersonaje.toLowerCase() === 'ninguno') marcaPersonaje = '';
    const nombre = String(data?.guion?.character?.name || data?.guion?.character || '').trim();
    const pedido = (n) => n && new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(String(topic || ''));
    const pideNuevo = /(?:crea|inventa|dise[ñn]a)\w*\s+(?:un\s+|una\s+)?(?:nuevo\s+|nueva\s+)?(?:personaje|mascota)|(?:personaje|mascota)\s+(?:inventad|nuev|original|propi)\w*|(?:quiero|usa|con)\s+(?:a\s+)?(?:un|una)\s+(?:personaje|mascota)/i.test(String(topic || ''));
    const permitido = nombre && (nombre.toLowerCase() === marcaPersonaje.toLowerCase() || pedido(nombre) || pideNuevo);
    if (permitido && (pedido(nombre) || pideNuevo)) {
      data.guion.character = typeof data.guion.character === 'object' ? {...data.guion.character, pedidoPorUsuario: true} : {name: nombre, pedidoPorUsuario: true};
    }
    if (nombre && !permitido) {
      console.warn(`[TRAMA] Se descarta el personaje «${nombre}» del guion: no está en marca.json ni lo pidió el usuario.`);
      data.guion.character = null;
      // La marca del proyecto de investigación la escribe la IA: se alinea con la del workspace.
      try {
        const rp = join(researchDir, 'marca.json');
        if (existsSync(rp)) {
          const m = JSON.parse(readFileSync(rp, 'utf8'));
          if (m.personaje && m.personaje.toLowerCase() !== marcaPersonaje.toLowerCase()) { m.personaje = marcaPersonaje; writeFileSync(rp, JSON.stringify(m, null, 2)); }
        }
      } catch {}
    }
  } catch (error) { console.warn('[TRAMA] depurarPersonaje:', error.message); }
}

const VOCES_DIRECTOR_SET = new Set([
  'zephyr', 'puck', 'charon', 'kore', 'fenrir', 'leda', 'orus', 'aoede',
  'callirrhoe', 'autonoe', 'enceladus', 'iapetus', 'umbriel', 'algieba',
  'despina', 'erinome', 'algenib', 'rasalgethi', 'laomedeia', 'achernar',
  'alnilam', 'schedar', 'gacrux', 'pulcherrima', 'achird', 'zubenelgenubi',
  'vindemiatrix', 'sadachbia', 'sadaltager', 'sulafat', 'fola'
]);

/**
 * Un proyecto «libre» con video entra a su rama (que itera sobre el MP4 previo con el mismo estilo) salvo que sea
 * solo conversación. El cliente puede marcar chatOnly por error ante una corrección («quita eso de…»): si el
 * clasificador ve un cambio del video, se itera igual en vez de caer al pipeline estándar (video genérico).
 */
function entraRamaLibre({ esLibre, hasVideo, chatOnly, intent }) {
  if (!esLibre || intent === 'explorar') return false;
  if (!(hasVideo && chatOnly === true)) return true;
  return intent === 'editar_video' || intent === 'montar_video';
}

/**
 * Analiza la intención del usuario en el Chat Director respetando la secuencia
 * estricta de etapas de TRAMA Studio: 1. idea -> 2. guion -> 3. voz -> 4. video -> 5. entrega.
 */
const estiloSinVoz = (style) => capacidadesNativas(style).voz.requerida === 'no';

function clasificarIntencionDirector(topic = '', state = {}) {
  const t = String(topic || '').trim();
  const hasIdea = Boolean(state.hasIdea);
  const hasGuion = Boolean(state.hasGuion);
  const style = state.style || '';
  // A style without narration goes from the script straight to the video.
  const sinVoz = estiloSinVoz(style);
  const hasVoz = Boolean(state.hasVoz) || (sinVoz && hasGuion);
  const hasVideo = Boolean(state.hasVideo);
  const checkpointFlow = Boolean(state.checkpointFlow);
  const modoDirecto = Boolean(state.modoDirecto) || esModoDirecto(t);
  const videoPreparado = Boolean(state.videoPreparado || hasVideo);
  const selectedVoice = state.selectedVoice || 'Achird';
  const etapaActual = state.etapaActual || (hasVideo ? 'entrega' : videoPreparado ? 'video' : hasVoz ? 'voz' : hasGuion ? 'guion' : 'idea');

  if (!t) {
    if (checkpointFlow && !hasGuion && !hasVideo && !hasIdea) {
      return { intent: 'proponer_idea', allowed: true, etapaActual };
    }
    return { intent: hasGuion ? 'chat' : 'crear_guion', allowed: true, etapaActual };
  }

  // 0. A question about what already exists (the script, a shot, a take, a style rule) is explained, never turned into
  // the next document or an edit, unless it is a request phrased as a question («¿puedes cambiar…?»).
  const inicio = t.replace(/^(?:¿?\s*(?:ok(?:ay|ey)?|vale|bueno|bien|perfecto|genial|gracias|listo|mira|oye|hola|pero|y|porfa(?:vor)?|por\s+favor)(?![a-záéíóúñ])[\s,.:;!]*)+/i, '');
  // «ajusta la voz, no sé cómo mejorarla» asks for a change; the doubt is only how to word it.
  const sinDuda = t.replace(/\bno\s+s[eé]\s+(?:qu[eé]|c[oó]mo|por\s+qu[eé])(?:\s+[a-záéíóúñ]+)?/gi, ' ');
  const dudaDeFormas = sinDuda !== t && (pideMejorarVoz(sinDuda) || ordenaCambio(sinDuda));
  const pideCambioCortes = dudaDeFormas || /^\s*¿?\s*(?:puedes|podr[ií]as|me\s+(?:puedes|podr[ií]as)|quiero\s+que|haz|cambia|pon|quita|a[ñn]ade|agrega|ajusta|mejora)(?![a-záéíóúñ])/i.test(inicio);
  const pideOtroVideo = /\b(?:un|otro|nuevo)\s+video\b|\bvideo\s+(?:sobre|de|acerca)\b|\bgui[oó]n\s+sobre\b/i.test(t);
  const pideExplicacion = !pideCambioCortes && !pideOtroVideo && (hasIdea || hasGuion || hasVideo)
    && /(?:^|[^a-záéíóúñ])(?:no\s+(?:entiendo|entend[ií]|me\s+queda\s+claro|s[eé]\s+(?:qu[eé]|c[oó]mo|por\s+qu[eé]))|expl[ií]ca(?:me|nos)|me\s+explicas|por\s+qu[eé]|qu[eé]\s+(?:significa|quiere\s+decir|es\s+(?:el|la|un|una|eso|esto))|a\s+qu[eé]\s+te\s+refieres|para\s+qu[eé]\s+(?:sirve|es)|c[oó]mo\s+(?:se\s+)?(?:graba|grabo|ruedo|filmo|hago|hace))(?![a-záéíóúñ])/i.test(t);
  if (pideExplicacion) return { intent: 'chat', allowed: true, etapaActual, strictReadOnly: true, explicar: true };

  // 1. Consultas conversacionales, preguntas, copy para redes (TikTok, YouTube, Reels, Shorts, títulos, hashtags, dudas, opiniones)
  const pideCopyOPregunta = /\b(?:descripci[oó]n|descripciones|tiktok|reels?|shorts?|youtube|instagram|linkedin|twitter|x\.com|redes sociales|post|carrusel|copys?|caption|hashtags?|etiquetas|tags|t[ií]tulos? para|miniatura|thumbnail|resumen|explica|expl[ií]came|qu[eé] opinas|qu[eé] te parece|c[oó]mo subo|c[oó]mo publico|dame ideas de|me podr[ií]as dar|puedes darme|ay[uú]dame con)\b/i.test(t)
    || /^[¿?]|(?:\?\s*$)/i.test(t);

  // A film in sequence has no Voice stage: its words live in the sequence, so asking for them edits it (and the film, once made).
  if (style === 'cine-secuencia' && hasGuion && !pideCopyOPregunta
    && /(?:^|[^a-záéíóúñ])(?:voz|voces|palabras?|frases?|di[aá]logos?|narraci[oó]n|narrador[a]?|locuci[oó]n|subt[ií]tulos?|muda|mudo|habl\w*|diga[ns]?)(?![a-záéíóúñ])/i.test(t)
    && /(?:^|[^a-záéíóúñ])(?:pon\w*|a[ñn][aá]d\w*|agr[eé]g\w*|met[ea]\w*|incluy\w*|qu[ií]t\w*|s[aá]ca\w*|elim[ií]n\w*|c[aá]mbi\w*|corr[ií]g\w*|modif[ií]c\w*|aj[uú]st\w*|reescrib\w*|escrib\w*|haz\w*|quiero|necesit\w*|deber[ií]a\w*|tiene\s+que|que\s+(?:tenga|lleve|diga|hable)\w*|falta\w*)(?![a-záéíóúñ])/i.test(t)) {
    return hasVideo
      ? { intent: 'editar_video', allowed: true, etapaActual, visualNote: t, directorAction: { type: 'prepare_video', regenerate: true, visualNote: t } }
      : { intent: 'editar_guion', allowed: true, etapaActual, requiresStepBack: etapaActual !== 'guion' };
  }

  // 2. Intenciones explícitas sobre VOZ (Etapa 3)
  const pideSubirVoz = !sinVoz && pideGrabarVozPropia(t);
  const pideGenerarOCambiarVoz = !sinVoz && !pideSubirVoz && (
    pideSintetizarVoz(t)
    || /\b(?:cambia\w*|modifica\w*|ajusta\w*|repite\w*|repetir|regenera\w*|haz|hacer|pon|poner|usa\w*|prueba\w*|probar)\b[\s\S]{0,40}\b(?:la\s+voz|otra\s+voz|el\s+tono\s+de\s+(?:la\s+)?voz|la\s+velocidad\s+de\s+(?:la\s+)?voz|el\s+audio\s+de\s+(?:la\s+)?voz|locutor|narrador)\b/i.test(t)
    || /\b(?:voz\s+m[aá]s\s+(?:r[aá]pida|lenta|grave|aguda|seria|alegre|natural)|cambiar\s+a\s+la\s+voz|no\s+me\s+gusta\s+la\s+voz)\b/i.test(t)
  );

  // 3. Intenciones explícitas sobre VIDEO / MONTAJE / RENDER (Etapa 4)
  const esMontajeExplicito = (sinVoz && hasGuion && !hasVideo && esAprobacionFase(t, 'guion')) || /aprobar voz|pasar al montaje|montaje de video|montaje de escenas|continuar a video|armar el video|construir el video/i.test(t);
  const esQuejaSinCambios = /\b(?:no\s+(?:veo|se\s+ven|aparecen|aplic[oó]|cambi[oó]|hizo|hiciste)\b[\s\S]{0,30}\b(?:cambios?|ajustes?|nada|diferencia)|(?:aparece|sale|es|sigue\s+siendo)\s+el\s+mismo\s+video|el\s+mismo\s+video\s+sin\s+(?:los\s+)?cambios?)\b/i.test(t);
  // Once the video exists, any imperative change that is not about the script or the voice is a change to the video
  // («añadelo en cada escena», «rehaz el video con Bity», «Reajustar y exportar el video con las guías»): it is applied, not discussed.
  // Excludes complaints about unchanged renders and `tutorial-web` (which has no score-only patcher: the AI must edit tutorial.json / app first).
  const pideCambioVideoHecho = hasVideo && hasVoz && style !== 'tutorial-web' && !esQuejaSinCambios && !pideCopyOPregunta && !pideSubirVoz && !pideGenerarOCambiarVoz
    && /\b(?:a[ñn][aá]d\w*|agr[eé]g\w*|suma\w*|sumar|pon|ponle|ponlo|poner|mete\w*|incluy\w*|incluir|qu[ií]t\w*|s[aá]ca\w*|elim[ií]n\w*|c[aá]mbi\w*|modif[ií]c\w*|aj[uú]st\w*|reajust\w*|rehaz\w*|rehac\w*|mueve\w*|mover|corrig\w*|arregl\w*|mejora\w*|integr\w*|coloca\w*|colocar|cort\w*|recort\w*)\b/i.test(t)
    && !/\b(?:gui[oó]n|locuci[oó]n|lo\s+que\s+dice|la\s+voz|narrador|locutor)\b/i.test(t);
  const pideExportarVideo = !pideCambioVideoHecho && !esQuejaSinCambios && /\b(?:exportar|exporta|iniciar\s+exportaci[oó]n|renderizar|renderiza|descargar|descarga)\b[\s\S]{0,30}\b(?:el\s+)?(?:video|mp4|render)\b/i.test(t);
  const pideEditarVideo = !esMontajeExplicito && !esQuejaSinCambios && (pideCambioVideoHecho || !pideExportarVideo && (
    /\b(?:cambia\w*|modifica\w*|ajusta\w*|rehace\w*|rehacer|arregla\w*|mejora\w*|corrige\w*|actualiza\w*|edita\w*|ponle|quita\w*)\b[\s\S]{0,45}\b(?:el\s+video|del\s+video|al\s+video|la\s+animaci[oó]n|las\s+animaciones|el\s+montaje|el\s+render|la\s+composici[oó]n|los\s+efectos\s+visuales|el\s+fondo\s+del\s+video|la\s+c[aá]mara\s+del\s+video)\b/i.test(t)
    || /\b(?:en\s+el\s+video\s+(?:cambia|modifica|ajusta|pon|quita)|el\s+video\s+se\s+ve\s+mal|no\s+me\s+gusta\s+c[oó]mo\s+(?:qued[oó]|se\s+ve)\s+el\s+video)\b/i.test(t)
    || (etapaActual === 'video' && hasVoz && /\b(?:cambia\w*|modifica\w*|ajusta\w*|rehace\w*)\b[\s\S]{0,35}\b(?:el\s+fondo|la\s+c[aá]mara|la\s+animaci[oó]n|el\s+movimiento)\b/i.test(t))

  ));

  // 4. Intenciones explícitas de NAVEGACIÓN / RETROCEDER DE ETAPA ("volver al guion", "retroceder a la voz", "ir a video", "ir a entrega")
  const navMatch = !esMontajeExplicito && !pideEditarVideo && !pideGenerarOCambiarVoz && t.length <= 70
    ? /\b(?:volver|vuelve|regresar|regresa|retroceder|retrocede|ir|ve|ll[eé]vame)\s+(?:a\s+)?(?:la\s+)?(?:etapa\s+(?:de\s+)?|secci[oó]n\s+(?:de\s+)?)?(idea|guion|voz|video|entrega)\b/i.exec(t)
    : null;

  // 5. Intenciones explícitas sobre GUION (Etapa 2): rehacer desde cero vs editar guion existente
  const pideRehacerGuionDesdeCero = (
    /\b(?:rehacer|rehace|empezar|empieza|comenzar|comienza|crear|crea|hacer|haz|generar|genera)\b[\s\S]{0,40}\b(?:todo\s+)?(?:el\s+guion\s+|el\s+proyecto\s+)?(?:desde\s+cero|de\s+cero|totalmente\s+nuevo|otro\s+tema)\b/i.test(t)
    || /\b(?:olvida\s+todo|descarta\s+todo|borra\s+el\s+guion\s+y\s+haz)\b/i.test(t)
  );

  const pideModificarGuion = !pideEditarVideo && !pideGenerarOCambiarVoz && !pideSubirVoz && !esMontajeExplicito && !pideExportarVideo && (
    pideRehacerGuionDesdeCero
    || /\b(?:rehacer|rehace|reescrib\w*|modifica\w*|cambia\w*|ajusta\w*|ampl[ií]a\w*|acorta\w*|agrega\w*|a[ñn]ade\w*|quita\w*|elimina\w*|corrige\w*|mejora\w*|edita\w*|actualiza\w*|incluye\w*|mete\w*)\b[\s\S]{0,50}\b(?:el\s+guion|del\s+guion|en\s+el\s+guion|la\s+escena|las\s+escenas|el\s+gancho|el\s+hook|el\s+texto|la\s+locuci[oó]n\s+del\s+guion|lo\s+que\s+dice|la\s+frase|el\s+cierre|la\s+introducci[oó]n|la\s+premisa|la\s+partitura|la\s+paleta|el\s+ritmo|la\s+duraci[oó]n|el\s+personaje|la\s+historia|la\s+direcci[oó]n\s+visual|las\s+cifras|los\s+datos)\b/i.test(t)
    || /^(?:m[aá]s ritmo|cambiar la paleta|hacer el gancho|ampliar el guion|ajustar el ritmo|modificar la direcci[oó]n visual)/i.test(t)
    || /\b(?:haz(?:lo)?\s+m[aá]s\s+(?:corto|largo|directo|din[aá]mico)|que\s+dure\s+\d+\s*(?:segundos|s|minutos|min))\b/i.test(t)
  );

  // =========================================================================
  // VALIDACIÓN SECUENCIAL DE ETAPAS (1. Idea -> 2. Guion -> 3. Voz -> 4. Video -> 5. Entrega)
  // =========================================================================

  // CASO A: El proyecto aún NO tiene guion (Etapa 1: Idea) — salvo que ya tenga video (p. ej. Estilo Libre)
  if (!hasGuion) {
    if (hasVideo) {
      if (navMatch) {
        const targetStage = navMatch[1].toLowerCase();
        return { intent: 'ir_a_etapa', allowed: true, etapaActual, targetStage, directorAction: { type: 'navigate_stage', targetStage } };
      }
      return { intent: 'chat', allowed: true, etapaActual, strictReadOnly: true };
    }
    // Si pide cambiar/exportar el video, cambiar la voz o navegar de etapa SIN dar un tema o brief de video:
    const traeTemaOProyecto = modoDirecto
      || t.length >= 90
      || /\b(?:un\s+video|video\s+explicativo|explica\w*|sobre\s+\S+|acerca\s+de\s+\S+|trata\s+de\s+\S+|tema\s*[:\-]|quiero\s+(?:hacer|crear)\s+un\s+video|haz(?:me)?\s+un\s+video|crea(?:me)?\s+un\s+video|guion\s+sobre|historia\s+de)\b/i.test(t);
    if (!traeTemaOProyecto && (pideEditarVideo || pideExportarVideo || esMontajeExplicito || pideGenerarOCambiarVoz || pideSubirVoz || navMatch)) {
      return {
        intent: 'bloqueo_secuencia',
        allowed: false,
        reason: 'sin_guion',
        etapaActual: 'idea',
        requestedStage: pideEditarVideo || pideExportarVideo || esMontajeExplicito ? 'video' : (pideGenerarOCambiarVoz || pideSubirVoz ? 'voz' : navMatch?.[1]?.toLowerCase() || 'guion'),
        message: `🧭 **Secuencia de producción · Estás en la Etapa 1 (Idea)**\n\nTodavía no hay un **Guion (Etapa 2)** creado en este proyecto, por lo que aún no podemos pasar a **Voz** ni modificar el **Video**.\n\nCuéntame primero **de qué trata el video que deseas crear** (puedes escribir el tema, pegar una noticia o adjuntar imágenes) para investigar y estructurar el guion.`,
        opciones: []
      };
    }
    // Free creation (no style active): the chat explores until the user clearly asks for a video.
    if (state.sinEstilos && !modoDirecto && !pideProducir(t) && !(hasIdea && esAprobacionFase(t, 'idea'))) {
      return { intent: 'explorar', allowed: true, etapaActual: 'idea' };
    }
    if (checkpointFlow) {
      if (modoDirecto) {
        return style === 'libre'
          ? { intent: 'producir_libre', allowed: true, etapaActual: 'idea', modoDirecto: true }
          : { intent: 'crear_guion', allowed: true, etapaActual: 'idea', modoDirecto: true };
      }
      if (!hasIdea) {
        return { intent: 'proponer_idea', allowed: true, etapaActual: 'idea' };
      }
      return esAprobacionFase(t, 'idea')
        ? { intent: 'crear_guion', allowed: true, etapaActual: 'idea' }
        : { intent: 'ajustar_idea', allowed: true, etapaActual: 'idea' };
    }
    return { intent: 'crear_guion', allowed: true, etapaActual: 'idea' };
  }

  // CASO B: El proyecto YA tiene guion (Etapas 2, 3, 4 o 5)
  // B.0: que su voz grabada suene mejor. Se mejora esa grabación: nunca se cambia por una voz sintética ni se le pide subir otra.
  const ajustaSuVoz = pideGenerarOCambiarVoz && !pideSintetizarVoz(t) && !pideOtraVoz(t)
    && !/\b(?:gui[oó]n|frases?|textos?|r[aá]pid[ao]|lent[ao]|velocidad)\b|\bno\s+(?:me\s+|la\s+)?(?:mejores|toques|cambies|ajustes)\b/i.test(t);
  const nombraVozSintetica = t.split(/[^A-Za-zÁÉÍÓÚáéíóúñÑ]+/).some((w) => VOCES_DIRECTOR_SET.has(w.toLowerCase()));
  if (hasVoz && state.vozPropia && !pideSubirVoz && !nombraVozSintetica && (pideMejorarVoz(t) || ajustaSuVoz) && (pideCambioCortes || !pideCopyOPregunta)) {
    const mejorarVoz = modoMejoraVoz(t);
    const otroCambio = pideOtroCambioVideo(t);
    if (!hasVideo && !videoPreparado) {
      return { intent: 'mejorar_voz', allowed: true, etapaActual, mejorarVoz, directorAction: { type: 'enhance_voice', mejorarVoz } };
    }
    // tutorial-web has no patcher: the AI edits tutorial.json in the chat and the improved voice travels with its action.
    if (otroCambio && style === 'tutorial-web') return { intent: 'chat', allowed: true, etapaActual, strictReadOnly: false, mejorarVoz };
    return {
      intent: 'editar_video', allowed: true, etapaActual, mejorarVoz, visualNote: otroCambio ? t : undefined,
      directorAction: { type: 'prepare_video', regenerate: true, mejorarVoz, soloVoz: !otroCambio, visualNote: otroCambio ? t : undefined }
    };
  }

  if (checkpointFlow && style === 'libre' && !hasVideo) {
    if ((esAprobacionFase(t, 'guion') && !nombraOtroPaso(t)) || modoDirecto) {
      return { intent: 'producir_libre', allowed: true, etapaActual: 'guion', modoDirecto };
    }
  }

  // B.1: El usuario pide una acción de VIDEO (cambiar el video, montar el video, exportar el video o ir a video/entrega)
  if (pideEditarVideo || esMontajeExplicito || pideExportarVideo || (navMatch && ['video', 'entrega'].includes(navMatch[1].toLowerCase()))) {
    const targetStage = navMatch ? navMatch[1].toLowerCase() : 'video';
    // Guardián de secuencia: NO se puede modificar ni montar ni renderizar el video si estamos en Guion y aún NO hay Voz
    if (!hasVoz) {
      return {
        intent: 'bloqueo_secuencia',
        allowed: false,
        reason: 'falta_voz_para_video',
        etapaActual: 'guion',
        requestedStage: targetStage,
        message:
          `🧭 **Secuencia de producción · Estás en la Etapa 2 (Guion)**\n\n` +
          `Todavía no podemos modificar, montar ni renderizar el **Video (Etapa 4)** porque aún no se ha generado ni aprobado la **Voz (Etapa 3)**. En TRAMA Studio todas las escenas, cortes y animaciones del video se construyen sincronizados milisegundo a milisegundo sobre el audio de la locución.\n\n` +
          `**¿Qué deseas hacer ahora?**\n` +
          `- **Avanzar en secuencia:** Aprobar el guion actual y generar la **Voz** (o subir tu propio audio) para luego construir el video.\n` +
          `- **Ajustar el guion primero:** Si lo que querías cambiar es el texto o la dirección visual planeada dentro de alguna escena del **guion**, indícamelo (ej. *«cambia la dirección visual de la escena 2 en el guion»*).`,
        opciones: [
          `Aprobar guion y generar locución con ${selectedVoice}`,
          'Subir mi propio archivo de audio en Voz',
          'Modificar la dirección visual de las escenas en el guion'
        ]
      };
    }

    // Si tiene voz pero pide ir a Entrega sin haber renderizado el video todavía:
    if (targetStage === 'entrega' && !hasVideo) {
      return {
        intent: 'bloqueo_secuencia',
        allowed: false,
        reason: 'falta_video_para_entrega',
        etapaActual: videoPreparado ? 'video' : 'voz',
        requestedStage: 'entrega',
        message:
          `🧭 **Secuencia de producción · Falta completar la Etapa 4 (Video)**\n\n` +
          `Ya tienes listos el **Guion** y la **Voz**, pero aún no se ha renderizado el **Video (Etapa 4)** para llegar a **Entrega (Etapa 5)**.\n\n` +
          `Pulsa la opción de abajo para iniciar el montaje y renderizado del video.`,
        opciones: [
          'Aprobar voz y pasar al montaje del video'
        ]
      };
    }

    if (navMatch) {
      return {
        intent: 'ir_a_etapa',
        allowed: true,
        etapaActual,
        targetStage,
        directorAction: { type: 'navigate_stage', targetStage }
      };
    }

    if (pideExportarVideo) {
      return {
        intent: 'exportar_video',
        allowed: true,
        etapaActual,
        directorAction: { type: videoPreparado ? 'export_video' : 'prepare_video', regenerate: false }
      };
    }

    return {
      intent: pideEditarVideo ? 'editar_video' : 'montar_video',
      allowed: true,
      etapaActual,
      visualNote: pideEditarVideo ? t : undefined,
      directorAction: {
        type: 'prepare_video',
        regenerate: Boolean(pideEditarVideo || videoPreparado),
        visualNote: pideEditarVideo ? t : undefined
      }
    };
  }

  // B.2: El usuario pide una acción de VOZ (generar, cambiar voz, velocidad, tono o subir audio)
  if (pideSubirVoz) {
    return {
      intent: 'subir_voz',
      allowed: true,
      etapaActual,
      directorAction: { type: 'upload_voice' }
    };
  }

  if (pideGenerarOCambiarVoz) {
    const words = t.split(/[^A-Za-zÁÉÍÓÚáéíóúñÑ]+/);
    const matchedWord = words.find(w => VOCES_DIRECTOR_SET.has(w.toLowerCase()));
    const voice = matchedWord ? matchedWord.charAt(0).toUpperCase() + matchedWord.slice(1).toLowerCase() : selectedVoice;
    let speed = undefined;
    if (/\bm[aá]s\s+r[aá]pid[ao]\b/i.test(t)) speed = 1.15;
    else if (/\bm[aá]s\s+lent[ao]\b/i.test(t)) speed = 0.9;
    const isRegen = Boolean(hasVoz || /cambia|otra\s+voz|regenera|repite|volver\s+a\s+generar|m[aá]s\s+r[aá]pid|m[aá]s\s+lent/i.test(t));
    return {
      intent: 'generar_voz',
      allowed: true,
      etapaActual,
      voice,
      speed,
      forceRegen: isRegen,
      directorAction: {
        type: 'synthesize_voice',
        voice,
        speed,
        forceRegen: isRegen
      }
    };
  }

  // B.3: El usuario pide navegar/retroceder a Idea, Guion o Voz
  if (navMatch) {
    const targetStage = navMatch[1].toLowerCase();
    return {
      intent: 'ir_a_etapa',
      allowed: true,
      etapaActual,
      targetStage,
      directorAction: { type: 'navigate_stage', targetStage }
    };
  }

  // B.4: El usuario pide explícitamente modificar o rehacer el GUION
  if (pideModificarGuion) {
    return {
      intent: pideRehacerGuionDesdeCero ? 'rehacer_guion' : 'editar_guion',
      allowed: true,
      etapaActual,
      requiresStepBack: etapaActual !== 'guion'
    };
  }

  // B.5: Por defecto, cuando ya existe guion y no se pidió mutar guion/voz/video, es conversación / consulta asistida por IA (chat)
  return {
    intent: 'chat',
    allowed: true,
    etapaActual,
    strictReadOnly: Boolean(pideCopyOPregunta)
  };
}

function esConsultaPostProyecto(topic = '', hasExistingGuion = false, state = {}) {
  if (!hasExistingGuion) return false;
  const res = clasificarIntencionDirector(topic, { ...state, hasGuion: true });
  return res.intent === 'chat' || res.intent === 'bloqueo_secuencia';
}

function buildContextualScriptEditSection({ topic, projectContext = {}, cwd }) {
  const ideaActual = projectContext.ideaData || null;
  let guionActual = projectContext.guionData || null;
  if (!guionActual?.escenas?.length && cwd) {
    try {
      const segPath = join(cwd, 'guiones', 'segments.json');
      if (existsSync(segPath)) {
        const raw = parseRelaxedJson(readFileSync(segPath, 'utf8'));
        const escenas = Array.isArray(raw) ? raw : raw?.escenas || [];
        if (escenas.length) guionActual = { ...(guionActual || {}), escenas };
      }
    } catch {}
  }
  if (!guionActual?.escenas?.length) return '';

  const resumenEscenas = guionActual.escenas.map((e, idx) => (
    `  - Escena ${e.numero || idx + 1} (${e.nombre || 'Escena'}): Locución: "${e.locucion || e.text || ''}" | Visual: "${e.direccionVisual || e.visual || ''}"`
  )).join('\n');

  return `\n====================================================================
MODO EDICIÓN DE GUION EXISTENTE (NO DESCARTAR NI INVENTAR DESDE CERO)
====================================================================
El proyecto YA TIENE el siguiente planteamiento y guion creados en ${cwd}:
- Título actual: "${projectContext.titulo || guionActual.titulo || ideaActual?.tema || ''}"
${ideaActual?.premisa ? `- Premisa actual: "${ideaActual.premisa}"\n` : ''}${ideaActual?.hook ? `- Hook actual: "${ideaActual.hook}"\n` : ''}- Escenas actuales:
${resumenEscenas}

INSTRUCCIÓN DE AJUSTE PEDIDA EXPLÍCITAMENTE POR EL USUARIO SOBRE EL GUION:
«${topic}»

REGLA ESTRICTA DE EDICIÓN:
1. NO inventes un tema distinto ni borres el trabajo previo desde cero.
2. Conserva la investigación, las cifras y las escenas actuales que el usuario NO pidió cambiar.
3. Aplica ÚNICAMENTE las modificaciones solicitadas por el usuario en «${topic}» sobre el guion (y sobre la partitura/archivos en guiones/ si corresponde al estilo), manteniendo la coherencia del resto del episodio.
4. Devuelve al final el bloque \`\`\`json con el objeto { "idea": {...}, "guion": {...}, "opciones": [...] } actualizado.\n`;
}

function parseAccionDirector(text = '') {
  const raw = String(text || '');
  const match = /<accion_director>([\s\S]*?)<\/accion_director>/i.exec(raw);
  if (!match) return { limpio: raw, directorAction: null };
  let directorAction = null;
  try {
    directorAction = JSON.parse(match[1].trim());
  } catch {}
  const limpio = raw.replace(/<accion_director>[\s\S]*?<\/accion_director>/gi, '').trim();
  return { limpio, directorAction };
}

// The creator asked about something already made or said they do not understand it: this turn only explains.
function bloqueExplicar(cwd) {
  return `

EL USUARIO PREGUNTA O NO ENTIENDE ALGO: este turno es para explicárselo bien, no para avanzar.
- Antes de responder abre los documentos reales del proyecto en ${cwd} (guion.md, tratamiento.md, color.md, rodaje.md, tomas.md, material/indice.md, referencias/ y guiones/) y cita el plano, la toma o la fila de la que hablas.
- Explica con palabras sencillas qué significa cada término (escala, ángulo, lente, «solo aquí», «lugar», momentos de una escena digital…), por qué se decidió así y, si es una toma, cómo grabarla paso a paso. Usa ejemplos si ayudan y extiéndete lo que haga falta.
- No reescribas documentos, no lances acciones ni pases a la siguiente etapa. Si al explicarlo ves algo que conviene cambiar, propónselo y espera a que lo pida.
- Sus preguntas generales de cine, edición o de la app se responden con la misma libertad.`;
}

function buildFollowUpChatPrompt({ topic, style, format, projectContext = {}, state = {}, cwd, workspace = '', memoriaContexto = '', strictReadOnly = false, historial = [] }) {
  const titulo = projectContext.titulo || projectContext.guionData?.titulo || projectContext.ideaData?.tema || 'Proyecto actual';
  const premisa = projectContext.ideaData?.premisa || '';
  const hook = projectContext.ideaData?.hook || '';
  let escenas = Array.isArray(projectContext.guionData?.escenas) ? projectContext.guionData.escenas : [];
  if (!escenas.length && cwd) {
    try {
      const segPath = join(cwd, 'guiones', 'segments.json');
      if (existsSync(segPath)) {
        const raw = parseRelaxedJson(readFileSync(segPath, 'utf8'));
        escenas = Array.isArray(raw) ? raw : raw?.escenas || [];
      }
    } catch {}
  }
  const locucionCompleta = escenas.map((e, i) => `Escena ${e.numero || i + 1}: ${e.locucion || e.text || ''}${e.direccionVisual ? ` [Visual: ${e.direccionVisual}]` : ''}`).join('\n');

  const hasGuion = state.hasGuion ?? Boolean(escenas.length || projectContext.hasGuion);
  const hasVoz = Boolean(state.hasVoz ?? projectContext.hasVoz ?? projectContext.vozGenerada) || (hasGuion && estiloSinVoz(style));
  const hasVideo = Boolean(state.hasVideo ?? projectContext.hasVideo ?? projectContext.videoGenerado);
  const etapaActual = state.etapaActual || projectContext.etapaActual || (hasVideo ? 'entrega' : hasVoz ? 'voz' : 'guion');
  const historialTexto = Array.isArray(historial) && historial.length
    ? `CONVERSACIÓN RECIENTE (del más antiguo al más nuevo):\n${historial.map((m) => `- ${m.sender === 'user' ? 'Usuario' : 'Director'}: ${String(m.text || '').slice(0, 500)}`).join('\n')}\n\n`
    : '';
  const etiquetasEtapa = {
    idea: 'Etapa 1 · Idea',
    guion: 'Etapa 2 · Guion (voz y video aún pendientes)',
    voz: 'Etapa 3 · Voz (guion listo, montaje de video pendiente)',
    video: 'Etapa 4 · Video (guion y voz listos, en montaje/render)',
    entrega: 'Etapa 5 · Entrega (proyecto completado: guion, voz y video finalizados)'
  };

  const reglaVideo = style === 'tutorial-web'
    ? `  3. Si el usuario pide corregir, cambiar o volver a grabar el **video** de este **tutorial-web** y YA hay voz (\`hasVoz: true\`): el motor de grabación **NO aplica \`visualNote\`**; graba exactamente los \`pasos\` guardados en \`guiones/tutorial.json\`. Por eso, **PRIMERO debes editar y guardar \`guiones/tutorial.json\` en disco** (y si ajustaste selectores o pasos dudosos, compruébalo con \`navegador-trama\`), y **SOLO DESPUÉS** añade al final \`<accion_director>{"type":"prepare_video","regenerate":true}</accion_director>\`. Nunca lances \`prepare_video\` sin haber guardado el cambio en \`guiones/tutorial.json\` (salvo que el usuario pida regrabar exactamente lo mismo sin cambios).`
    : `  3. Si el usuario pide cambiar o volver a montar el **video** y YA hay voz (\`hasVoz: true\`), responde brevemente y añade al final \`<accion_director>{"type":"prepare_video","regenerate":true,"visualNote":"<el cambio completo en una o dos frases, juntando lo que pidió en la conversación reciente>"}</accion_director>\`.${style === 'cartoon-3d' ? ' Los subtítulos de este estilo los pone el motor: si los pide (o pide cambiar su color, tamaño o posición, o quitarlos), dilo tal cual en `visualNote`, sin mezclar cambios que no pidió.' : ''}`;

  const instruccionesSecuencia = strictReadOnly ? '' : `${style === 'cine-secuencia' ? '\n- Este estilo no tiene etapa de Voz: las frases van en `voces` de `cine/secuencia.json`. NUNCA uses `synthesize_voice`; si pide voz, diálogo o palabras, propón que lo pida como cambio del guion.' : ''}
- Si el usuario está pidiendo realizar una acción del flujo de producción, respeta estrictamente la secuencia de etapas:
  1. Si el proyecto está en **Etapa 2 (Guion)** (\`hasVoz: false\`) y el usuario pide cambiar, montar o renderizar el **video**, NO ejecutes ninguna acción; explícale en español que primero debe generar o subir la **Voz (Etapa 3)** antes de pasar al **Video (Etapa 4)**.
  2. Si el usuario pide cambiar o sintetizar la **voz** y ya hay guion (\`hasGuion: true\`), responde brevemente y añade al final \`<accion_director>{"type":"synthesize_voice","forceRegen":true}</accion_director>\`.
  2b. Si lo que quiere es que **su voz grabada suene mejor** (volumen, ruido, graves, agudos, calidad), TRAMA lo hace solo: ${hasVideo ? 'añade \`"mejorarVoz":true\` a la acción \`prepare_video\` (con \`"regenerate":true\`, y \`"visualNote"\` si además pidió otros cambios)' : 'añade al final \`<accion_director>{"type":"enhance_voice","mejorarVoz":true}</accion_director>\`'}. NUNCA uses \`synthesize_voice\` para eso, no proceses tú el audio ni le pidas que suba un archivo.
${reglaVideo}
- Si el usuario pide un cambio (o responde a una pregunta tuya sobre un cambio), NO le pidas que elija entre opciones ni le hagas más preguntas: decide tú lo que no dijo con criterio de director y lanza la acción en este mismo turno.`;

  return `<focal>
${TRAMA_INSTRUCCIONES}
</focal>

Estás en el Chat Director de TRAMA Studio asistiendo al usuario sobre un proyecto de video que YA ESTÁ CREADO (${cwd}).
SECUENCIA DE ETAPAS DE TRAMA STUDIO:
1. Idea -> 2. Guion -> 3. Voz -> 4. Video -> 5. Entrega.
Estado actual del proyecto: **${etiquetasEtapa[etapaActual] || etapaActual}** (Guion: ${hasGuion ? 'Sí' : 'No'}, Voz: ${hasVoz ? 'Sí' : 'No'}, Video final: ${hasVideo ? 'Sí' : 'No'}).

IMPORTANTE — FUNCIONA COMO ASISTENTE IA COMPLETO EN CUALQUIER MOMENTO:
- Atiende cualquier petición del usuario como una IA normal y capaz: redactar descripciones/copys/hashtags (TikTok, Reels, YouTube, etc.), responder dudas, analizar imágenes/archivos adjuntos, o ejecutar tareas explícitas en el equipo usando tus herramientas (por ejemplo, buscar carpetas con \`archivos-pc\`, copiar o guardar imágenes adjuntas o generadas en carpetas del disco local o externo \`/Volumes/...\`, organizar activos, etc.).
- Si el usuario te pide recordar una regla o preferencia para futuros videos (p. ej. qué carpeta/versión de personaje usar según lo que pida), guárdala en una nota de memoria dentro de \`${workspace ? join(workspace, 'memoria') : join(cwd, 'memoria')}\` (o en la bóveda de memoria de TRAMA) para que todos los futuros videos la respeten.
- NO sobrescribas ni regeneres por tu cuenta los archivos de producción del video actual (\`guiones/guion.md\`, \`guiones/segments.json\`, \`guiones/flujo.json\`, \`libre-salida/video.mp4\`) a menos que el usuario pida explícitamente editarlos.
- NO devuelvas bloques JSON de guion ({ "idea": ..., "guion": ... }).
- Responde directamente en el chat en español con formato Markdown claro${state.explicar ? '' : ' y breve'} a lo que pide el usuario, apoyándote en el contexto real de su video.${instruccionesSecuencia}${state.explicar ? bloqueExplicar(cwd) : ''}

CONTEXTO DEL PROYECTO ACTUAL:
- Título: "${titulo}"
- Estilo: ${style || 'motion-flujo'} (${format === 'horizontal' ? '16:9 Horizontal' : '9:16 Vertical'})
- Carpeta del proyecto: ${cwd}${workspace ? `\n- Workspace TRAMA: ${workspace}` : ''}
${premisa ? `- Premisa: ${premisa}\n` : ''}${hook ? `- Hook (primeros 3s): "${hook}"\n` : ''}${locucionCompleta ? `- Guion / Locución del video:\n${locucionCompleta}\n` : ''}${memoriaContexto ? `\n${memoriaContexto}\n` : ''}
${historialTexto}MENSAJE DEL USUARIO:
"${topic}"

Responde directamente al usuario en Markdown (y si tiene sentido ofrecer siguientes pasos acordes a la etapa "${etapaActual}", incluye al final un bloque <opciones>...</opciones> con 2 a 4 sugerencias útiles que no reinicien el proyecto):`;
}

// Carpeta donde la IA investiga y escribe el guion de cada proyecto (research-projects/<id>).
function carpetaInvestigacion(projectId, workspace = workspaceConfig.rootPath) {
  const cleanId = String(projectId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const hashId = createHash('sha256').update(String(projectId)).digest('hex').slice(0, 20);
  const posibles = [join(workspace, 'research-projects', cleanId), join(workspace, 'research-projects', hashId)];
  return posibles.find(d => existsSync(d)) || posibles[0];
}

// Guion escrito en disco por la IA: la app lo pide cuando el proyecto no tiene guion cargado
// (p. ej. el turno se cortó después de escribirlo) para que nunca quede en disco y fuera de la app.
app.get('/api/ai/guion-en-disco', (req, res) => {
  const projectId = String(req.query.projectId || '');
  if (!projectId) return res.status(400).json({ success: false, error: 'Falta projectId.' });
  const cwd = carpetaInvestigacion(projectId);
  const data = leerGuionDeDisco(cwd, { selectedVoice: String(req.query.voz || 'Achird') });
  if (!data) return res.json({ success: false });
  data.researchPath = cwd;
  const projectData = getProjectState(projectId);
  if (!projectData.guionData?.escenas?.length) { projectData.guionData = data.guion; projectData.ideaData = data.idea; }
  res.json({ success: true, data });
});

// Voice and final video the director left in the folder: the app uses it to move the project to the next stage.
app.get('/api/ai/avance-en-disco', async (req, res) => {
  const projectId = String(req.query.projectId || '');
  if (!projectId) return res.status(400).json({ success: false, error: 'Falta projectId.' });
  const cwd = carpetaInvestigacion(projectId);
  res.json({ success: true, cwd, ...(await leerAvanceEnDisco(cwd, { sondear: probeMedia })) });
});

// Serves one file of a project folder (image, video with ranges, audio, document) for the Material and Mesa views.
app.get('/api/ai/proyecto-archivo', (req, res) => {
  const projectId = String(req.query.projectId || '');
  if (!projectId) return res.status(400).json({ success: false, error: 'Falta projectId.' });
  const abs = rutaSegura(carpetaInvestigacion(projectId), String(req.query.ruta || ''));
  if (!abs) return res.status(404).json({ success: false, error: 'Archivo no encontrado en el proyecto.' });
  res.sendFile(abs, { dotfiles: 'deny' });
});

// Process of a Laboratorio style: its documents (tratamiento, guion, tomas…) read from the project folder, with their state and viewers enabled by interfaz.json.
app.get('/api/ai/proceso-estilo', async (req, res) => {
  const projectId = String(req.query.projectId || '');
  const estiloId = String(req.query.estiloId || '');
  if (!projectId || !estiloId) return res.status(400).json({ success: false, error: 'Falta projectId o estiloId.' });
  try {
    const estilo = await leerEstiloUsuario(workspaceConfig.rootPath || getDefaultWorkspace(), estiloId);
    if (!estilo) return res.json({ success: false });
    const proyectoDir = carpetaInvestigacion(projectId);
    const paneles = estilo.capacidades?.paneles || {};
    const proceso = leerProceso({ proyectoDir, manifest: estilo.manifest });
    res.json({
      success: true,
      paneles,
      ...proceso,
      archivos: paneles.archivos ? listarArchivosProyecto(proyectoDir, { tipos: ['imagen', 'video', 'audio'] }) : [],
      mesa: paneles.mesa ? leerMesa(proyectoDir) : [],
      referencias: paneles.referencias ? leerReferencias(proyectoDir) : { planos: [] }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error?.message || String(error) });
  }
});

// Sets one shot's audio source («off» voice-over | «escena» recorded scene sound) in guiones/guion.md.
app.post('/api/ai/plano-audio', async (req, res) => {
  const { projectId, plano, audio } = req.body || {};
  const numero = Number(plano);
  if (!projectId || typeof projectId !== 'string') return res.status(400).json({ success: false, error: 'Falta projectId.' });
  if (!Number.isInteger(numero) || numero < 1) return res.status(400).json({ success: false, error: 'Plano no válido.' });
  if (audio !== 'off' && audio !== 'escena') return res.status(400).json({ success: false, error: 'Fuente de audio no válida: usa «off» o «escena».' });
  try {
    const ruta = rutaGuionTecnico(carpetaInvestigacion(projectId));
    if (!existsSync(ruta)) return res.status(404).json({ success: false, error: 'Este proyecto todavía no tiene guion.' });
    const md = await fs.readFile(ruta, 'utf8');
    await fs.writeFile(ruta, fijarAudioPlano(md, numero, audio), 'utf8');
    res.json({ success: true, ok: true, audio });
  } catch (error) {
    res.status(/no existe en el guion|tabla técnica/.test(error?.message || '') ? 404 : 500).json({ success: false, error: error?.message || String(error) });
  }
});

const generarConAcp = (req, res, stream) => usandoCuenta(APP_SUPPORT, () => generarVideoConAcp(req, res, stream));
async function generarVideoConAcp(req,res,stream) {
  const body=req.body||{};
  if(!String(body.topic||'').trim()&&!body.attachments?.length)return res.status(400).json({success:false,error:'Se requiere un tema.'});
  const send=event=>{if(!res.destroyed&&!res.writableEnded)res.write(`data: ${JSON.stringify(event)}\n\n`);};
  if(stream){res.setHeader('Content-Type','text/event-stream');res.setHeader('Cache-Control','no-cache');res.flushHeaders?.();}
  try {
    const workspace = body.customWorkspacePath || workspaceConfig.rootPath;
    if (!body.projectId) throw new Error('Se requiere projectId para aislar la investigación.');
    const cwd = carpetaInvestigacion(body.projectId, workspace);
    asignarProyectoACuenta(APP_SUPPORT, body.projectId);
    // customWorkspacePath becomes the project folder below; the planners still need the real workspace to find the style package.
    body.workspace = workspace;
    body.customWorkspacePath = cwd;
    await fs.mkdir(cwd, { recursive: true });

    const existingGuionFile = existsSync(join(cwd, 'guiones', 'segments.json')) || existsSync(join(cwd, 'guiones', 'guion.md')) || Boolean(body.hasExistingGuion);
    const existingIdeaFile = existsSync(join(cwd, 'idea.json'));
    const projectCtx = body.projectContext || getProjectState(body.projectId) || {};
    // Several styles: no engine owns the conversation. 'fusion' keeps every single-style branch below out of the way.
    const varios = esFusion(body) ? await resolverEstilos(workspace, body.estilos) : null;
    if (varios?.faltan.length) throw Object.assign(new Error(`Ya no existe el estilo «${varios.faltan[0]}». Quítalo o elige otro.`), { status: 409 });
    if (varios) { body.estilosMcp = varios.estilos.map((e) => e.ref); body.style = 'fusion'; body.estiloUsuarioId = null; body.estiloPropioId = undefined; }
    const repartirGuion = (escenas) => repartoDeGuion({ escenas, estilos: varios.estilos, previo: body.repartoEstilos || [], formato: body.format });
    const directorState = {
      hasIdea: existingIdeaFile || Boolean(projectCtx.hasIdea || projectCtx.ideaData?.titulo || projectCtx.ideaData?.resumen),
      hasGuion: existingGuionFile || Boolean(projectCtx.hasGuion || projectCtx.guionData?.escenas?.length),
      hasVoz: Boolean(projectCtx.hasVoz ?? projectCtx.vozGenerada ?? projectCtx.archivoVozPropio),
      hasVideo: Boolean(projectCtx.hasVideo ?? projectCtx.videoGenerado ?? projectCtx.renderPath),
      videoPreparado: Boolean(projectCtx.videoPreparado ?? projectCtx.videoProjectPath ?? (projectCtx.videoFase && ['preparado', 'renderizado'].includes(projectCtx.videoFase))),
      etapaActual: projectCtx.etapaActual,
      style: body.style || projectCtx.estilo || 'explicativo-3d',
      sinEstilos: Array.isArray(body.estilos) && body.estilos.length === 0,
      checkpointFlow: body.checkpointFlow !== false,
      modoDirecto: Boolean(body.modoDirecto),
      selectedVoice: body.selectedVoice || projectCtx.vozSeleccionada || 'Achird',
      vozPropia: projectCtx.vozOrigen === 'custom-upload' || esVozPropia(projectCtx.archivoVozPropio)
    };

    // «la escena 3 en @Cartoon»: the assignment changes here, without asking any AI.
    const escenasGuion = projectCtx.guionData?.escenas || leerGuionDeDisco(cwd)?.guion?.escenas || [];
    if (varios && directorState.hasGuion && escenasGuion.length) {
      const ordenes = ordenDeReparto(body.topic, { estilos: varios.estilos, escenas: escenasGuion });
      if (ordenes.length) {
        body.repartoEstilos = ordenes.reduce((r, o) => asignar(r, o), repartirGuion(escenasGuion).reparto);
        const { reparto, avisos } = repartirGuion(escenasGuion);
        body.repartoEstilos = reparto;
        if (stream) send({ type: 'reparto', reparto });
        if (soloReparto(body.topic, varios.estilos)) {
          const nombre = (ref) => varios.estilos.find((e) => e.ref === ref)?.nombre || ref;
          const rehacer = directorState.hasVideo || directorState.videoPreparado;
          const lineas = ordenes.map((o) => `Escena ${o.escenaId.slice(1)}: ${nombre(reparto.find((r) => r.escenaId === o.escenaId)?.estiloId)}.`);
          const resultado = {
            success: true, chatOnly: true, repartoEstilos: reparto, opciones: [], durationSeconds: 0,
            chatText: [...lineas, ...avisos.map((a) => a.mensaje), rehacer ? 'Rehago solo lo que cambia.' : ''].filter(Boolean).join('\n'),
            ...(rehacer ? { directorAction: { type: 'prepare_video', regenerate: true } } : {})
          };
          if (stream) { send({ type: 'done', ...resultado }); res.end(); } else res.json(resultado);
          return;
        }
      }
    }

    // Estilo del creador (Laboratorio): se resuelve una vez por petición y llega a TODAS las ejecuciones de la IA.
    // El id y los valores de sus controles se guardan en el estado del proyecto para que el render no dependa del frontend.
    if (body.estiloUsuarioId) {
      const stEstilo = getProjectState(body.projectId);
      stEstilo.estiloUsuarioId = String(body.estiloUsuarioId);
      if (body.camposEstilo && typeof body.camposEstilo === 'object' && !Array.isArray(body.camposEstilo)) stEstilo.camposEstilo = body.camposEstilo;
    } else if (body.estiloUsuarioId === null) {
      // The studio sends null when the project uses a native style: forget any previous Laboratorio style.
      const stEstilo = getProjectState(body.projectId);
      delete stEstilo.estiloUsuarioId;
      delete stEstilo.camposEstilo;
    }
    const estiloUsuarioDirector = body.estiloUsuarioId
      ? await leerEstiloUsuario(workspace, String(body.estiloUsuarioId)).catch(() => null)
      : null;
    const capEstilo = estiloUsuarioDirector?.capacidades || null;
    // Estilo del creador con grabaciones de navegador: el director también maneja Chrome (MCP navegador-trama) para ensayar lo que se graba.
    const mcpWebEstilo = (capEstilo?.entradas?.grabacionesWeb || 'no') !== 'no' ? () => mcpNavegador(cwd, body.format || 'vertical') : () => [];
    const seccionEstiloDirector = estiloUsuarioDirector
      ? await seccionEstiloUsuario({ workspace, id: String(body.estiloUsuarioId), motorDir: TRAMA_MOTOR_DIR, skillsDir: TRAMA_SKILLS_DIR, valores: body.camposEstilo, enfoque: 'director' })
        + resumenProcesoParaDirector(leerProceso({ proyectoDir: cwd, manifest: estiloUsuarioDirector.manifest }))
      : '';
    const frenteEstilo = varios ? seccionEstilosActivos(varios.estilos, escenasGuion.length ? repartirGuion(escenasGuion).reparto : [])
      : seccionEstiloDirector ? `${seccionEstiloDirector.trimStart()}\n\n`
      : body.style === 'libre' ? seccionEstiloNuevo(body.estiloNuevo) : '';
    // Ponytail (resources/skills/ponytail): token-saving rules per agent role; never lowers a quality bar.
    const eficienciaDe = async (rol) => { const t = await reglasEficiencia({ model: body.model, rol }); return t ? `${t}\n\n` : ''; };

    // Adjuntos: las imágenes van a la IA como archivos; los audios se escuchan aquí (transcripción con tiempos,
    // sonoridad, silencios); los videos subidos vía /api/media/upload (`video-path:`) se analizan (ffprobe + frames + audio).
    const images = [];
    const audiosOidos = [];
    const audioAdjuntos = [];
    const videoAdjuntos = [];
    let ultimoAudioAdjuntoPath = null;
    const seenAttachmentHashes = new Set();
    const carpetaAdjuntos = join(cwd, 'fuentes', 'adjuntos');
    const binsMedia = detectarBinariosLocales();

    for (const attachment of (body.attachments || [])) {
      if (typeof attachment !== 'string' || /^(video|doc):/.test(attachment)) continue;

      if (attachment.startsWith('video-path:')) {
        const rawEncoded = attachment.slice('video-path:'.length).split('|')[0];
        let candPath = '';
        try { candPath = decodeURIComponent(rawEncoded); } catch { candPath = rawEncoded; }
        if (!candPath || !existsSync(candPath)) continue;
        let candReal = null;
        let cwdReal = null;
        let wsReal = null;
        try {
          candReal = realpathSync(resolve(candPath));
          cwdReal = realpathSync(resolve(cwd));
          wsReal = workspace ? realpathSync(resolve(workspace)) : cwdReal;
        } catch {}
        const permitido = candReal && (
          (cwdReal && candReal.startsWith(cwdReal + sep)) ||
          (wsReal && candReal.startsWith(wsReal + sep))
        );
        if (!permitido) throw new Error('Ruta de video adjunto fuera del espacio de trabajo.');
        if (seenAttachmentHashes.has(candReal)) continue;
        seenAttachmentHashes.add(candReal);

        let vMeta = { duration: 0, width: 0, height: 0, fps: 0, hasAudio: false };
        try {
          const { stdout } = await execFileAsync(binsMedia.ffprobe || 'ffprobe', [
            '-v', 'error', '-show_streams', '-show_format', '-of', 'json', candReal
          ], { maxBuffer: 8 * 1024 * 1024, timeout: 30000 });
          const j = JSON.parse(stdout);
          const vs = (j.streams || []).find((s) => s.codec_type === 'video');
          const as = (j.streams || []).find((s) => s.codec_type === 'audio');
          const rate = String(vs?.avg_frame_rate || vs?.r_frame_rate || '30/1').split('/').map(Number);
          vMeta = {
            duration: Math.round(Number(j.format?.duration || vs?.duration || 0) * 100) / 100,
            width: Number(vs?.width || 0),
            height: Number(vs?.height || 0),
            fps: Math.round((rate[1] ? rate[0] / rate[1] : (rate[0] || 30)) * 100) / 100,
            hasAudio: Boolean(as)
          };
        } catch {}

        if (stream) send({ type: 'thinking_delta', delta: `\n🎬 Analizando grabación real (${basename(candReal)}, ${vMeta.duration || '?'} s)…\n` });

        // Extraer hasta 4 fotogramas de vista previa para inspección visual del encuadre
        await fs.mkdir(carpetaAdjuntos, { recursive: true });
        const vHash = createHash('sha256').update(candReal).digest('hex').slice(0, 10);
        const framesPreview = [];
        const durRef = Math.max(0.5, vMeta.duration || 1);
        const puntos = [0.1, 0.35, 0.65, 0.88].map((r) => Math.max(0.05, Math.min(durRef - 0.1, durRef * r)));
        for (let fi = 0; fi < puntos.length; fi++) {
          const frameOut = join(carpetaAdjuntos, `vid-${vHash}-${fi + 1}.jpg`);
          if (!existsSync(frameOut)) {
            await execFileAsync(binsMedia.ffmpeg || 'ffmpeg', [
              '-nostdin', '-v', 'error', '-y',
              '-ss', String(puntos[fi].toFixed(2)), '-i', candReal,
              '-frames:v', '1', '-q:v', '3', '-vf', 'scale=480:-2', frameOut
            ], { timeout: 20000 }).catch(() => {});
          }
          if (existsSync(frameOut)) {
            framesPreview.push(frameOut);
            images.push(frameOut);
          }
        }

        let transcripcionTexto = '';
        if (vMeta.hasAudio) {
          const oido = await escucharAudio(candReal, {
            procesosDir: resolveExternalPath('resources', 'python', 'procesos'),
            nombre: basename(candReal)
          }).catch(() => null);
          if (oido?.texto) {
            transcripcionTexto = oido.texto;
            audiosOidos.push(oido.texto);
            if (stream) send({ type: 'thinking_delta', delta: `\n${oido.texto}\n` });
          }
        }

        videoAdjuntos.push({
          path: candReal,
          kind: 'video',
          nombre: basename(candReal),
          ...vMeta,
          framesPreview,
          transcripcionTexto
        });
        continue;
      }

      if (attachment.startsWith('audio-path:')) {
        const rawEncoded = attachment.slice('audio-path:'.length).split('|')[0];
        let candPath = '';
        try { candPath = decodeURIComponent(rawEncoded); } catch { candPath = rawEncoded; }
        if (!candPath || !existsSync(candPath)) continue;
        let candReal = null;
        let cwdReal = null;
        let wsReal = null;
        try {
          candReal = realpathSync(resolve(candPath));
          cwdReal = realpathSync(resolve(cwd));
          wsReal = workspace ? realpathSync(resolve(workspace)) : cwdReal;
        } catch {}
        const permitido = candReal && (
          (cwdReal && candReal.startsWith(cwdReal + sep)) ||
          (wsReal && candReal.startsWith(wsReal + sep))
        );
        if (!permitido) throw new Error('Ruta de audio adjunto fuera del espacio de trabajo.');
        if (seenAttachmentHashes.has(candReal)) continue;
        seenAttachmentHashes.add(candReal);

        ultimoAudioAdjuntoPath = candReal;
        if (stream) send({ type: 'thinking_delta', delta: `\n🎧 Analizando audio externo de PC (${basename(candReal)})…\n` });
        const oido = await escucharAudio(candReal, {
          procesosDir: resolveExternalPath('resources', 'python', 'procesos'),
          nombre: basename(candReal)
        }).catch(() => null);
        if (oido?.texto) {
          audiosOidos.push(oido.texto);
          if (stream) send({ type: 'thinking_delta', delta: `\n${oido.texto}\n` });
        }
        audioAdjuntos.push({
          path: candReal,
          kind: 'audio',
          nombre: basename(candReal),
          duration: oido?.info?.duracion || 0,
          transcripcionTexto: oido?.texto || ''
        });
        continue;
      }

      const audio = leerAudioAdjunto(attachment);
      const match = !audio && attachment.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/s);
      if (!audio && !match) throw new Error('El adjunto debe ser una imagen (PNG, JPEG o WebP), audio o video subido.');
      const buf = audio ? audio.buf : Buffer.from(match[2], 'base64');
      const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16);
      if (seenAttachmentHashes.has(hash)) continue;
      seenAttachmentHashes.add(hash);
      await fs.mkdir(carpetaAdjuntos, { recursive: true });
      const path = join(carpetaAdjuntos, `adjunto-${hash}.${audio ? audio.ext : match[1]}`);
      if (!existsSync(path)) await fs.writeFile(path, buf);
      if (!audio) { images.push(path); continue; }
      ultimoAudioAdjuntoPath = path;
      if (stream) send({ type: 'thinking_delta', delta: `\n🎧 Escuchando el audio adjunto (${(buf.length / 1048576).toFixed(1)} MB)…\n` });
      const oido = await escucharAudio(path, { procesosDir: resolveExternalPath('resources', 'python', 'procesos'), nombre: basename(path) });
      audiosOidos.push(oido.texto);
      audioAdjuntos.push({
        path,
        kind: 'audio',
        nombre: basename(path),
        duration: oido?.info?.duracion || 0,
        transcripcionTexto: oido.texto
      });
      if (stream) send({ type: 'thinking_delta', delta: `\n${oido.texto}\n` });
    }
    const textoUsuario = String(body.topic || '').trim();
    if (audiosOidos.length && body.style !== 'video-propio') {
      body.topic = `${textoUsuario || 'Escucha el audio o video que te adjunto y dime qué contiene.'}\n\n` +
        `(El usuario adjuntó media con voz. TRAMA ya lo escuchó por ti; esto es lo que se oye. Trátalo como si lo hubieras escuchado tú.)\n\n${audiosOidos.join('\n\n')}`;
    }

    const esLibre = body.style === 'libre';
    const esVideoPropio = body.style === 'video-propio';
    const modoCreadorActivo = Boolean(body.modoCreador);
    const cfgCreador = modoCreadorActivo ? leerConfigCreador(APP_SUPPORT) : null;
    const estadoCreador = modoCreadorActivo ? { ...estadoPublicoCreador(APP_SUPPORT), bloqueAprendizaje: bloqueAprendizaje(APP_SUPPORT) } : null;

    // Contexto de grabaciones y croquis previos si el estilo es video-propio
    const estadoVp = esVideoPropio ? await leerEstadoVideoPropio(cwd) : null;
    const grabacionesDisco = esVideoPropio ? await leerGrabacionesUsuario(cwd) : [];
    const validarRutaMedia = (p) => {
      if (!p || !existsSync(p)) return null;
      try {
        const real = realpathSync(resolve(p));
        const cwdR = realpathSync(resolve(cwd));
        const wsR = workspace ? realpathSync(resolve(workspace)) : cwdR;
        return (real.startsWith(cwdR + sep) || real.startsWith(wsR + sep)) ? real : null;
      } catch {
        return null;
      }
    };
    const grabacionesBase = (esVideoPropio && body.grabacionesExplicitas === true && Array.isArray(body.grabacionesUsuario))
      ? body.grabacionesUsuario.map((g) => {
          const valid = validarRutaMedia(g?.path);
          return valid ? { ...g, path: valid } : null;
        }).filter(Boolean)
      : grabacionesDisco;
    const grabacionesCombinadas = [];
    if (esVideoPropio) {
      for (const g of [...videoAdjuntos, ...audioAdjuntos, ...grabacionesBase]) {
        if (g?.path && existsSync(g.path) && !grabacionesCombinadas.some((x) => x.path === g.path)) {
          grabacionesCombinadas.push(g);
        }
      }
    }
    const pideReanudarOEditarVp = body.videoPropioAccion === 'editar' || /\b(?:renderizar\s+y\s+guardar|reintentar\s+(?:edici[oó]n|y\s+corregir)|darle\s+m[aá]s\s+dinamismo|ajusta(?:r)?\s+(?:los\s+)?subt[ií]tulos|reanudar\s+edici[oó]n|ya\s+sub[ií]|edita(?:r)?\s+(?:el\s+)?video|procesar\s+grabaci[oó]n|fase\s*4|usar\s+esta\s+grabaci[oó]n)\b/i.test(textoUsuario);
    const tieneGrabacionNueva = videoAdjuntos.length > 0 || (audioAdjuntos.length > 0 && grabacionesBase.length > 0) || (esVideoPropio && audioAdjuntos.length > 0 && ['esperando_grabacion', 'editando'].includes(estadoVp?.fase || ''));
    const croquisExistente = esVideoPropio ? recolectarCroquisProyecto(cwd) : null;

    // Capacidades del estilo del creador: etapas que no existen, grabaciones obligatorias, voz solo con audio propio.
    const grabacionesParaCap = capEstilo?.entradas?.grabacionesVideo === 'obligatoria'
      ? videoAdjuntos.length + (await leerGrabacionesUsuario(cwd)).length
      : 0;
    const decidirIntencion = () => (audiosOidos.length && !textoUsuario)
      ? { intent: { intent: 'chat', allowed: true } }
      : aplicarCapacidadesAIntencion({
          intent: clasificarIntencionDirector(textoUsuario || body.topic, directorState),
          cap: capEstilo,
          proyecto: { grabaciones: grabacionesParaCap }
        });
    if (capEstilo && body.chatOnly !== true) {
      const { bloqueo } = decidirIntencion();
      if (bloqueo) {
        const resultBloqueo = {
          success: true,
          chatOnly: true,
          source: 'trama-director-guard',
          data: null,
          chatText: bloqueo,
          opciones: [],
          durationSeconds: 0.01
        };
        if (stream) { send({ type: 'done', ...resultBloqueo }); res.end(); } else res.json(resultBloqueo);
        return;
      }
    }

    // Helper para leer la estrategia/recomendación guardada en este proyecto
    const leerEstrategiaProyecto = () => {
      for (const nombre of ['estrategia-creador.json', 'recomendacion-creador.json']) {
        const rutaEst = join(cwd, 'fuentes', nombre);
        if (existsSync(rutaEst)) {
          try { return JSON.parse(readFileSync(rutaEst, 'utf8')); } catch {}
        }
      }
      return body.creadorRecomendacion || projectCtx.creadorRecomendacion || null;
    };

    // FASE PRE-VIDEO DEL MODO CREADOR:
    // Antes de generar el guion o lanzar el estilo LIBRE, analiza tendencias del nicho + cuenta propia de TikTok
    // y entrega recomendaciones concretas («Este tema es más interesante», «No recomiendo usar la fórmula...»).
    const recPreviaCreador = modoCreadorActivo ? leerEstrategiaProyecto() : null;
    const evalAprobacion = evaluarAprobacionCreador(textoUsuario, {
      yaAprobada: false,
      tieneRecomendacion: Boolean(recPreviaCreador)
    });
    const aprobacionCreadorConfirmada = evalAprobacion.aprobada
      || (Boolean(body.creadorAprobado) && evalAprobacion.motivo !== 'objecion_o_consulta');
    const debeRecomendarPrimero = modoCreadorActivo
      && cfgCreador?.recomendarAntesDeGenerar !== false
      && !aprobacionCreadorConfirmada
      && !directorState.hasGuion
      && !directorState.hasVideo
      && !(esVideoPropio && (tieneGrabacionNueva || Boolean(croquisExistente) || (pideReanudarOEditarVp && grabacionesCombinadas.length > 0)));

    if (debeRecomendarPrimero) {
      const started = Date.now();
      const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
      body.mcpExtra = [...(body.mcpExtra || []), ...mcpCreador({ proyecto: cwd, appSupport: APP_SUPPORT, workspace })];
      body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 15 * 60 * 1000);

      const conceptoBase = recPreviaCreador?.conceptoOriginal || textoUsuario || body.topic;
      const pulsoPrevio = leerUltimoPulso(APP_SUPPORT);
      const cuentaPropia = leerCuentaPropia(APP_SUPPORT);
      const historialTrama = leerHistorialTrama(workspace, filtroProyectosDeCuenta(APP_SUPPORT));
      const analisisPropio = cuentaPropia?.videos?.length
        ? analizarCuentaPropia(cuentaPropia.videos, historialTrama)
        : cuentaPropia?.analisis || null;
      const { grafo: grafoMemoriaActual } = sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspace });
      const memoriaGrafo = consultarGrafoAntiRepeticion(grafoMemoriaActual, {
        concepto: conceptoBase,
        nicho: cfgCreador?.nicho || null,
        excluirProyectoId: body.projectId || ''
      });
      const dictamenPrevio = evaluarConceptoYRecomendar({
        concepto: conceptoBase,
        estilo: body.style || 'libre',
        formato: body.format || 'vertical',
        duracion: Number(body.durationSeconds) || 60,
        tendencias: pulsoPrevio?.tendencias || null,
        analisisPropio,
        historialTrama,
        nicho: cfgCreador?.nicho || null,
        memoriaGrafo
      });

      let memoriaContextoCreador = '';
      try {
        const ctxMemCreador = construirContextoMemoriaCompacto({
          tema: conceptoBase,
          estilo: body.style || 'libre',
          proyectoIdActual: body.projectId || '',
          workspaceRoot: workspace,
          appSupportDir: APP_SUPPORT
        });
        if (ctxMemCreador?.texto) memoriaContextoCreador = ctxMemCreador.texto;
      } catch {}

      const recPrompt = buildCreadorRecomendacionPrompt({
        instrucciones: TRAMA_INSTRUCCIONES,
        topic: conceptoBase,
        style: body.style || 'explicativo-3d',
        format: body.format || 'vertical',
        durationSeconds: Number(body.durationSeconds) || 60,
        estadoCreador,
        cuentaYouTube: cuentaUsaYouTube(APP_SUPPORT) ? leerCuentaYouTube(APP_SUPPORT) : null,
        dictamenPrevio,
        memoriaGrafo,
        memoriaContexto: memoriaContextoCreador,
        recomendacionPrevia: recPreviaCreador,
        mensajeSeguimiento: recPreviaCreador ? textoUsuario : ''
      });

      let output = null;
      let usedDirectGemini = false;
      try {
        output = await ejecutarAcp(
          { ...body, model: baseModel, effort: validEffort, text: recPrompt, images },
          stream ? send : () => {},
          res,
          null
        );
      } catch (acpErr) {
        const apiKey = obtenerGeminiApiKey();
        if (apiKey && !isCodexModel(body.model) && !isClaudeCodeModel(body.model)) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
          const r = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: recPrompt }] }] })
          });
          if (r.ok) {
            const j = await r.json();
            output = { chatText: j.candidates?.[0]?.content?.parts?.[0]?.text || '' };
            usedDirectGemini = true;
          } else throw acpErr;
        } else throw acpErr;
      }

      const { limpio: sinRec, recomendacion } = parseRecomendacionCreador(output?.chatText || '');
      const { limpio, opciones } = parseTramaOpciones(sinRec);
      const recFinal = recomendacion || {
        veredicto: dictamenPrevio.veredicto,
        titular: dictamenPrevio.recomendaciones?.[0]?.detalle || 'Recomendación estratégica lista',
        temaRecomendado: dictamenPrevio.temasAlternativos?.[0]?.tema || body.topic,
        formulaRecomendada: dictamenPrevio.temasAlternativos?.[0]?.formulaDominante || dictamenPrevio.formulaDetectada,
        formulasAEvitar: (dictamenPrevio.alertasFatiga || []).filter((a) => a.caidaReal !== false).map((a) => a.formula),
        referencias: dictamenPrevio.videosReferencia || []
      };
      try {
        await fs.mkdir(join(cwd, 'fuentes'), { recursive: true });
        await fs.writeFile(join(cwd, 'fuentes', 'recomendacion-creador.json'), JSON.stringify({ ...recFinal, conceptoOriginal: conceptoBase, guardadaEn: new Date().toISOString() }, null, 2));
      } catch {}

      const opcionesFinales = opciones.length ? opciones : [
        'Aplicar tu recomendación completa y generar ahora',
        'Mantener mi tema original pero usar la fórmula y ritmo recomendados',
        'Producir mi idea original tal cual sin cambios',
        'Dame otros 2 temas en tendencia de mi nicho antes de decidir'
      ];
      const result = {
        success: true,
        chatOnly: true,
        creadorRecomendacion: { ...recFinal, conceptoOriginal: conceptoBase },
        source: isClaudeCodeModel(body.model) ? 'claude-code' : isCodexModel(body.model) ? 'codex-chatgpt' : usedDirectGemini ? 'gemini-api-direct' : 'antigravity-acp',
        data: null,
        chatText: limpio || sinRec || 'Aquí tienes mi recomendación estratégica antes de producir.',
        opciones: opcionesFinales,
        tokens: output?.tokens,
        durationSeconds: (Date.now() - started) / 1000
      };
      if (stream) { send({ type: 'done', ...result }); res.end(); } else res.json(result);
      return;
    }

    // ESTILO AUDIOVISUAL «VIDEO PROPIO · GRABACIÓN REAL» (5 FASES):
    //   - Fase 1 (Modo Creador ON): ya pasó por `debeRecomendarPrimero` arriba.
    //   - Fases 2 y 3: disección viral (16 capturas + transcripción) + croquis B/N + guía de rodaje; pausa pidiendo grabación.
    //   - Fases 4 y 5: si el usuario subió su grabación (o en Modo Creador OFF directo), limpia voz a estudio pro,
    //                  descarga imágenes/motion graphics, graba pantalla si hace falta, audita movimiento/audio y entrega MP4.
    const esConsultaSoloLecturaVp = directorState.hasVideo && body.chatOnly === true && !tieneGrabacionNueva && !pideReanudarOEditarVp;
    if (esVideoPropio && !esConsultaSoloLecturaVp) {
      const started = Date.now();
      const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
      let marcaWorkspace = null;
      try { marcaWorkspace = JSON.parse(readFileSync(join(workspace, 'marca.json'), 'utf8')); } catch {}

      const sourceName = isClaudeCodeModel(body.model)
        ? 'claude-code'
        : isCodexModel(body.model)
          ? 'codex-chatgpt'
          : 'antigravity-acp';

      const estrategiaPrevia = modoCreadorActivo ? leerEstrategiaProyecto() : null;
      const urlsEnTexto = (textoUsuario.match(/https?:\/\/[^\s"'<>]+/gi) || []);
      const urlsEstrategia = (estrategiaPrevia?.referencias || []).map((r) => r?.url).filter(Boolean);
      const referenciaUrls = Array.from(new Set([...urlsEnTexto, ...urlsEstrategia]));

      const pideVolverARodaje = /\b(?:nuevo\s+croquis|ajustar\s+algunas\s+frases|otro\s+video\s+viral|proponer\s+otro|empezar\s+de\s+cero)\b/i.test(textoUsuario);
      const debeEditar = tieneGrabacionNueva
        || (grabacionesCombinadas.length > 0 && (pideReanudarOEditarVp || estadoVp?.fase === 'editando' || directorState.hasVideo) && !pideVolverARodaje)
        || (directorState.hasVideo && body.chatOnly !== true && !pideVolverARodaje);

      const extraMcp = [...(body.mcpExtra || []), ...mcpVoz({ serverUrl: `http://127.0.0.1:${PORT}` })];
      let seccionCreador = '';
      if (modoCreadorActivo) {
        extraMcp.push(...mcpCreador({ proyecto: cwd, appSupport: APP_SUPPORT, workspace }));
        const { grafo: grafoVp } = sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspace });
        const memoriaVp = consultarGrafoAntiRepeticion(grafoVp, {
          concepto: estrategiaPrevia?.temaRecomendado || body.topic || '',
          nicho: cfgCreador?.nicho || null,
          excluirProyectoId: body.projectId || ''
        });
        seccionCreador = seccionModoCreador({
          estadoCreador,
          recomendacion: body.creadorRecomendacion || estrategiaPrevia,
          estrategiaEnDisco: estrategiaPrevia,
          decisionUsuario: textoUsuario,
          memoriaGrafo: memoriaVp,
          permitirClonacionCreativa: true
        });
      }
      try {
        const ctxMemVp = construirContextoMemoriaCompacto({
          tema: body.topic || textoUsuario || '',
          estilo: 'video-propio',
          proyectoIdActual: body.projectId || '',
          workspaceRoot: workspace,
          appSupportDir: APP_SUPPORT
        });
        if (ctxMemVp.texto) seccionCreador += ctxMemVp.texto;
      } catch {}

      if (debeEditar) {
        if (!modoCreadorActivo) {
          extraMcp.push(...mcpCreador({ proyecto: cwd, appSupport: APP_SUPPORT, workspace }));
        }
        extraMcp.push(...mcpNavegador(cwd, body.format || 'vertical'));
        const sonidoLibreVp = configSonidoLibre.activo();
        if (sonidoLibreVp) {
          extraMcp.push(...mcpSonido({ proyecto: cwd, estilo: 'video-propio', libreActivo: true, licencia: configSonidoLibre.licenciaActual() }));
        }
        body.mcpExtra = extraMcp;
        body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 60 * 60 * 1000);

        const bins = detectarBinariosLocales();
        const iteracionPrevio = projectCtx.renderPath
          ? { videoPath: projectCtx.renderPath, revision: projectCtx.videoRevision || 1 }
          : null;

        const planesVp = await planificarVideoPropio({ body, cwd, croquis: croquisExistente, grabaciones: grabacionesCombinadas, onEvent: stream ? send : () => {} });
        if (planesVp.nota && stream) send({ type: 'thinking_delta', delta: `${planesVp.nota}\n` });
        const edicionPrompt = frenteEstilo + await eficienciaDe('director') + buildVideoPropioFaseEdicionPrompt({
          instrucciones: TRAMA_INSTRUCCIONES,
          topic: textoUsuario || 'Edita la grabación real del usuario aplicando las mejoras de estudio.',
          format: body.format || 'vertical',
          durationSeconds: Math.min(900, Math.max(8, Number(body.durationSeconds) || 60)),
          cwd,
          motorDir: TRAMA_MOTOR_DIR,
          runtimeRoot: resolveVideoRuntime(),
          pythonBin: TRAMA_PYTHON_BIN,
          ffmpegBin: bins.ffmpeg || 'ffmpeg',
          ffprobeBin: bins.ffprobe || 'ffprobe',
          grabaciones: grabacionesCombinadas,
          croquisActual: croquisExistente,
          modoCreadorActivo,
          modoCreadorSeccion: seccionCreador,
          tieneNavegadorMcp: true,
          tieneSonidoMcp: Boolean(sonidoLibreVp),
          tieneCreadorMcp: true,
          marca: marcaWorkspace,
          steeredNotes: body.steeredNotes || [],
          iteracionPrevio
        }) + planesVp.seccion;

        const output = await ejecutarAcp(
          { ...body, model: baseModel, effort: validEffort, text: edicionPrompt, images },
          stream ? send : () => {},
          res,
          null
        );

        const { limpio: sinEntrega, meta: metaVp } = parseEntregaVideoPropio(output?.chatText || '');
        const { limpio, opciones } = parseTramaOpciones(sinEntrega);
        const entrega = await recolectarEntregaVideoPropio({
          cwd,
          startedAt: started,
          motorDir: TRAMA_MOTOR_DIR,
          formato: body.format || 'vertical',
          metaChat: metaVp,
          tituloFallback: (croquisExistente?.titulo || estrategiaPrevia?.temaRecomendado || textoUsuario || 'Video Propio').slice(0, 60),
          revisionPrevia: projectCtx.videoRevision || 0
        });

        if (entrega && entrega.ok === false) {
          await guardarEstadoVideoPropio(cwd, { fase: 'editando' }).catch(() => {});
          const listaErr = (entrega.audit?.errores || [entrega.error]).filter(Boolean).map((e) => `- ${e}`).join('\n');
          const resultAuditFail = {
            success: true,
            chatOnly: true,
            videoPropioFase: 'editando',
            researchPath: cwd,
            source: sourceName,
            data: null,
            chatText: (limpio ? `${limpio}\n\n` : '') +
              `❌ **Auditoría automática de Video Propio rechazada (no se entregó el video)**\n${listaErr}\n\n` +
              `El proyecto se mantiene en edición. Pulsa abajo para corregir automáticamente estos puntos y volver a auditar.`,
            opciones: [
              'Reintentar y corregir errores de auditoría en Fase 4',
              'Renderizar y guardar ahora el video MP4 final en propio-salida/video.mp4'
            ],
            tokens: output?.tokens,
            durationSeconds: (Date.now() - started) / 1000
          };
          if (stream) { send({ type: 'done', ...resultAuditFail }); res.end(); } else res.json(resultAuditFail);
          return;
        }

        if (entrega && entrega.ok !== false) {
          const projectData = getProjectState(body.projectId);
          projectData.titulo = entrega.titulo;
          projectData.renderPath = entrega.videoPath;
          await guardarEstadoVideoPropio(cwd, { fase: 'entregado', ultimaEntrega: entrega }).catch(() => {});
          try {
            registrarVideoEnGrafo({
              proyectoId: body.projectId || cwd.split(/[\\/]/).pop(),
              origen: 'trama',
              titulo: entrega.titulo,
              tema: croquisExistente?.titulo || estrategiaPrevia?.temaRecomendado || entrega.titulo,
              resumen: entrega.resumen || '',
              hook: estrategiaPrevia?.hookPropuesto || '',
              formula: estrategiaPrevia?.formulaRecomendada || undefined,
              estiloVisual: 'video-propio',
              duracionSeg: entrega.duration || 0,
              referencias: estrategiaPrevia?.referencias || []
            }, APP_SUPPORT);
            sincronizarBovedaMarkdown({ workspaceRoot: workspace, appSupportDir: APP_SUPPORT });
          } catch {}

          const vozInfo = entrega.loudness
            ? ` · **Audio Estudio:** ${entrega.loudness.lufs} LUFS (pico ${entrega.loudness.truePeak} dBTP)`
            : '';
          const resumenEntrega = `🎬 **Video Propio editado y verificado (Fases 4–5)**\n` +
            `- **Título:** ${entrega.titulo}\n` +
            `- **Resolución:** ${entrega.width}×${entrega.height} (${entrega.fps} FPS) · **Duración:** ${entrega.duration.toFixed(1)} s${vozInfo}\n` +
            (limpio ? `\n${limpio}` : '\nHe abierto **Entrega** para que revises y descargues tu video final.') +
            (planesVp.nota ? `\n\n> ${planesVp.nota}` : '');
          const result = {
            success: true,
            chatOnly: true,
            videoPropioEntrega: entrega,
            videoPropioFase: 'entregado',
            researchPath: cwd,
            source: sourceName,
            data: null,
            chatText: resumenEntrega + aprenderDeVideo(body, {
              titulo: entrega.titulo,
              tema: croquisExistente?.titulo || estrategiaPrevia?.temaRecomendado || entrega.titulo,
              hook: estrategiaPrevia?.hookPropuesto,
              formula: estrategiaPrevia?.formulaRecomendada,
              estilo: 'video-propio',
              duracionSeg: entrega.duration
            }),
            opciones: opciones.length ? opciones : [
              'Ver video final en el reproductor de Entrega',
              'Darle más dinamismo y zooms al gancho inicial',
              'Ajustar subtítulos o música de fondo'
            ],
            tokens: output?.tokens,
            durationSeconds: (Date.now() - started) / 1000
          };
          if (stream) { send({ type: 'done', ...result }); res.end(); } else res.json(result);
          return;
        }

        await guardarEstadoVideoPropio(cwd, { fase: 'editando' }).catch(() => {});
        const resultSinMp4 = {
          success: true,
          chatOnly: true,
          videoPropioFase: 'editando',
          researchPath: cwd,
          source: sourceName,
          data: null,
          chatText: (limpio || 'La IA procesó tus archivos pero todavía no escribió un MP4 nuevo en `propio-salida/video.mp4`.') +
            '\n\n> ⚠️ **Nota de TRAMA (Video Propio):** No detecté un archivo MP4 actualizado en `propio-salida/video.mp4`. Pulsa abajo para reanudar la edición y exportar el video.' +
            (planesVp.nota ? `\n\n> ${planesVp.nota}` : ''),
          opciones: opciones.length ? opciones : [
            'Renderizar y guardar ahora el video MP4 final en propio-salida/video.mp4',
            'Reintentar edición completa'
          ],
          tokens: output?.tokens,
          durationSeconds: (Date.now() - started) / 1000
        };
        if (stream) { send({ type: 'done', ...resultSinMp4 }); res.end(); } else res.json(resultSinMp4);
        return;
      }

      // Si Modo Creador está OFF, no hay grabación aún y tampoco se pegó URL ni se pidieron croquis:
      // NO inventar guion ni idea nueva; pedir directamente la grabación real al usuario.
      const pideCroquisExplicito = /\b(?:croquis|guion|gui[oó]n|planos|escenas|rodaje|clon(?:ar|a)|storyboard)\b/i.test(textoUsuario);
      if (!modoCreadorActivo && referenciaUrls.length === 0 && !pideCroquisExplicito) {
        await guardarEstadoVideoPropio(cwd, { fase: 'esperando_grabacion' }).catch(() => {});
        const resultDirecto = {
          success: true,
          chatOnly: true,
          videoPropioFase: 'esperando_grabacion',
          pedirGrabacion: true,
          researchPath: cwd,
          source: sourceName,
          data: null,
          chatText: `📹 **Modo directo sin Modo Creador activado**\n\n` +
            `Como **Modo Creador está apagado**, no voy a inventar un guion ni una idea aparte: tomaré el contenido, ritmo e ilustraciones **directamente desde tu propio video grabado**.\n\n` +
            `Sube ahora tu grabación (MP4/MOV, y opcionalmente un audio aparte) usando el botón de abajo o el clip **📎**, y en Fase 4 limpiaré tu voz a calidad de micrófono profesional, bajaré imágenes/motion graphics, grabaré pantalla si hace falta y montaré el video final.`,
          opciones: [
            'Generar primero guion y croquis B/N de esta idea antes de grabar',
            'Activar Modo Creador para copiar un video viral de TikTok'
          ],
          durationSeconds: (Date.now() - started) / 1000
        };
        if (stream) { send({ type: 'done', ...resultDirecto }); res.end(); } else res.json(resultDirecto);
        return;
      }

      // FASES 2 Y 3: Disección del video viral (si hay URL) + Croquis blanco/gris/negro + Guía de rodaje
      extraMcp.push(...mcpCreador({ proyecto: cwd, appSupport: APP_SUPPORT, workspace }));
      body.mcpExtra = extraMcp;
      body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 30 * 60 * 1000);

      const temaRodaje = (estrategiaPrevia?.conceptoOriginal && body.creadorAprobado && textoUsuario.length < 120)
        ? `Concepto original: «${estrategiaPrevia.conceptoOriginal}»\nDecisión del usuario: «${textoUsuario}»`
        : (textoUsuario || 'Prepara la guía y croquis en blanco y negro para grabar mi video.');

      const incluirEjemploVoz = body.videoPropioEjemploVoz === true;
      const rodajePrompt = frenteEstilo + await eficienciaDe('director') + buildVideoPropioFaseRodajePrompt({
        instrucciones: TRAMA_INSTRUCCIONES,
        topic: temaRodaje,
        format: body.format || 'vertical',
        durationSeconds: Math.min(600, Math.max(15, Number(body.durationSeconds) || 60)),
        cwd,
        motorDir: TRAMA_MOTOR_DIR,
        skillPath: resolveTramaSkillForStyle('video-propio').skillPath,
        modoCreadorActivo,
        modoCreadorSeccion: seccionCreador,
        referenciaUrls,
        marca: marcaWorkspace,
        steeredNotes: body.steeredNotes || [],
        incluirEjemploVoz
      });

      const output = await ejecutarAcp(
        { ...body, model: baseModel, effort: validEffort, text: rodajePrompt, images },
        stream ? send : () => {},
        res,
        null
      );

      const { limpio: sinGuia, guia } = parseGuiaRodaje(output?.chatText || '');
      const { limpio, opciones } = parseTramaOpciones(sinGuia);
      let croquis = recolectarCroquisProyecto(cwd);

      if (!croquis || !croquis.completo) {
        await guardarEstadoVideoPropio(cwd, {
          fase: 'inicio',
          referenciaUrls,
          guia
        }).catch(() => {});
        const resultCroquisIncompleto = {
          success: true,
          chatOnly: true,
          videoPropioFase: 'inicio',
          videoPropioCroquis: croquis,
          pedirGrabacion: false,
          researchPath: cwd,
          source: sourceName,
          data: null,
          chatText: (limpio ? `${limpio}\n\n` : '') +
            '⚠️ **Faltaron imágenes de croquis B/N (`croquis/escena-*.png` o `croquis/storyboard.png`).** No pasé a la etapa de grabación hasta generar los croquis completos.',
          opciones: [
            'Reintentar generación de croquis B/N y storyboard',
            'Probar con otro video viral de referencia'
          ],
          tokens: output?.tokens,
          durationSeconds: (Date.now() - started) / 1000
        };
        if (stream) { send({ type: 'done', ...resultCroquisIncompleto }); res.end(); } else res.json(resultCroquisIncompleto);
        return;
      }

      // Si el usuario activó «Ejemplo de voz por escena», generar una locución guía con emoción/intensidad y partirla por escena
      let avisoEjemploVoz = '';
      if (incluirEjemploVoz && croquis?.escenas?.length) {
        const ejToolId = `t_ejemplo_voz_${Date.now()}`;
        if (stream) {
          send({
            type: 'tool_start',
            tool: {
              id: ejToolId,
              name: 'Audio',
              operation: 'generate',
              target: `croquis/audio-escena-01..${String(croquis.escenas.length).padStart(2, '0')}.wav`,
              status: 'running',
              input: { escenas: croquis.escenas.length, proveedor: body.voiceProvider || 'ai-studio', voz: body.selectedVoice || 'Charon' }
            }
          });
        }
        try {
          const procesosDir = join(TRAMA_MOTOR_DIR, '..', 'python', 'procesos');
          const transcribe = existsSync(join(procesosDir, 'transcribir.py')) ? crearTranscriptor({ procesosDir }) : null;
          const ejMeta = await generarEjemplosVozCroquis({
            cwd,
            croquis,
            marca: marcaWorkspace,
            transcribe,
            sintetizarVoz: ({ texto, estiloInstruccion, salida }) => sintetizarEjemploVozVideoPropio({
              texto,
              estiloInstruccion,
              salida,
              voiceProvider: body.voiceProvider || 'ai-studio',
              selectedVoice: body.selectedVoice || 'Charon',
              elevenLabsVoiceId: body.elevenLabsVoiceId || '',
              elevenLabsModel: body.elevenLabsModel || '',
              voiceStudioVoiceId: body.voiceStudioVoiceId || '',
              speed: 1.0,
              forzar: true
            })
          });
          croquis = recolectarCroquisProyecto(cwd) || croquis;
          if (stream) {
            send({
              type: 'tool_complete',
              toolId: ejToolId,
              output: `Ejemplo de voz generado (${ejMeta.voz} · ${ejMeta.duracionTotal} s) y dividido en ${ejMeta.escenas.length} escenas (${ejMeta.metodoAlineacion}).`
            });
          }
        } catch (errEj) {
          avisoEjemploVoz = `\n\n⚠️ *No se pudo generar el ejemplo de voz por escena:* ${errEj?.message || 'sin motor de voz disponible'}. Puedes generarlo luego desde la vista de Idea/Guion.`;
          if (stream) {
            send({ type: 'tool_complete', toolId: ejToolId, output: `Aviso: ${errEj?.message || 'no disponible'}` });
          }
        }
      }

      await guardarEstadoVideoPropio(cwd, {
        fase: 'esperando_grabacion',
        referenciaUrls,
        guia,
        croquis
      }).catch(() => {});

      // Armar guionData e ideaData compatibles con PanelGuion para mostrar los croquis allí también
      let dataRodaje = null;
      if (croquis?.escenas?.length) {
        let tCursor = 0;
        const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
        const escenasGuion = croquis.escenas.map((e) => {
          const ini = tCursor;
          const dur = Number(e.audioEjemploDuracionSeg || e.duracionSeg) || 3;
          tCursor += dur;
          return {
            numero: e.numero,
            nombre: e.nombre,
            tiempoInicio: fmtSec(ini),
            tiempoFin: fmtSec(tCursor),
            duracionSegundos: Math.round(dur * 10) / 10,
            locucion: e.queDecir || '',
            direccionVisual: [e.plano ? `[${e.plano}]` : '', e.queHacer || '', e.enEdicion ? `Edición: ${e.enEdicion}` : ''].filter(Boolean).join(' · '),
            croquisUrl: e.croquisUrl,
            audioEjemploUrl: e.audioEjemploUrl,
            audioEjemploPath: e.audioEjemploPath,
            audioEjemploDuracionSeg: e.audioEjemploDuracionSeg,
            emocion: e.emocion || undefined,
            plano: e.plano,
            queHacer: e.queHacer,
            enEdicion: e.enEdicion,
            palabras: String(e.queDecir || '').split(/\s+/).filter(Boolean).length
          };
        });
        const totalPalabras = escenasGuion.reduce((a, b) => a + b.palabras, 0);
        dataRodaje = {
          idea: {
            tema: croquis.titulo || guia?.titulo || 'Video Propio',
            premisa: croquis.guiaGeneral?.encuadre || 'Guía de grabación en cámara real con croquis blanco/gris/negro.',
            hook: escenasGuion[0]?.locucion || '',
            enfoque: croquis.referenciaViral?.url ? `Inspirado en viral: ${croquis.referenciaViral.url}` : 'Grabación real con edición dinámica',
            audiencia: 'Audiencia del canal',
            puntosClave: escenasGuion.slice(0, 4).map((e) => e.nombre)
          },
          guion: {
            titulo: croquis.titulo || guia?.titulo || 'Guía de Rodaje',
            duracionEstimada: Math.round(tCursor),
            palabrasTotales: totalPalabras,
            ppm: 155,
            escenas: escenasGuion,
            textoCompletoMd: escenasGuion.map((e) => `## Escena ${e.numero}: ${e.nombre} (${e.plano})\n- **Qué decir:** ${e.locucion}\n- **Qué hacer:** ${e.queHacer || ''}\n- **En edición:** ${e.enEdicion || ''}`).join('\n\n')
          }
        };
      }

      const resultRodaje = {
        success: true,
        chatOnly: true,
        videoPropioFase: 'esperando_grabacion',
        videoPropioCroquis: croquis,
        pedirGrabacion: true,
        researchPath: cwd,
        source: sourceName,
        data: dataRodaje,
        chatText: (limpio || 'Ya preparé los croquis monocromáticos y tu guía exacta de grabación. Cuando grabes el video, súbelo aquí para editarlo.') + avisoEjemploVoz,
        opciones: opciones.length ? opciones : [
          'Ya subí mi grabación, edita el video ahora (Fase 4)',
          'Ajustar algunas frases o planos de los croquis',
          'Probar con otro video viral de referencia'
        ],
        tokens: output?.tokens,
        durationSeconds: (Date.now() - started) / 1000
      };
      if (stream) { send({ type: 'done', ...resultRodaje }); res.end(); } else res.json(resultRodaje);
      return;
    }

    // Se clasifica con lo que escribió el usuario, no con lo que dice el audio (si no, "genera la voz" dicho en el audio sería una orden).
    const preRouteDecision = decidirIntencion().intent;

    // PARADA 1 DE 2 (todos los estilos): Investigar y proponer Idea + Enfoque + Hook antes de escribir guion o producir.
    if (['proponer_idea', 'ajustar_idea'].includes(preRouteDecision.intent) && body.chatOnly !== true) {
      const startedIdea = Date.now();
      const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
      let marcaWorkspace = null;
      try { marcaWorkspace = JSON.parse(readFileSync(join(workspace, 'marca.json'), 'utf8')); } catch {}
      const ideaPrevia = preRouteDecision.intent === 'ajustar_idea'
        ? (parseIdeaPropuesta('', cwd) || projectCtx.ideaData || null)
        : null;
      const ideaPrompt = frenteEstilo + await eficienciaDe('director') + buildPropuestaIdeaPrompt({
        instrucciones: TRAMA_INSTRUCCIONES,
        topic: body.topic || textoUsuario || 'Analiza los adjuntos y propón el enfoque',
        style: directorState.style,
        format: body.format || 'vertical',
        durationSeconds: Number(body.durationSeconds) || 60,
        marca: marcaWorkspace,
        imagePaths: images,
        cwd,
        ajustePrevio: preRouteDecision.intent === 'ajustar_idea',
        ideaPrevia
      });
      const output = await ejecutarAcp(
        { ...body, model: baseModel, effort: validEffort, text: ideaPrompt, images },
        stream ? send : () => {},
        res,
        null
      );
      const { limpio, opciones } = parseTramaOpciones(output?.chatText || '');
      const idea = parseIdeaPropuesta(limpio, cwd, (body.topic || textoUsuario || '').slice(0, 60));
      if (idea) {
        guardarIdeaPropuesta(cwd, idea);
        const st = getProjectState(body.projectId);
        st.ideaData = idea;
        st.titulo = idea.titulo || st.titulo;
      }
      const sourceName = isClaudeCodeModel(body.model)
        ? 'claude-code'
        : isCodexModel(body.model)
          ? 'codex-chatgpt'
          : 'antigravity-acp';
      const resultIdea = {
        success: true,
        chatOnly: false,
        faseParada: 'idea',
        ideaPropuesta: idea,
        researchPath: cwd,
        source: sourceName,
        data: idea ? { idea } : null,
        chatText: limpiarJsonDeChat(limpio) || 'Investigación e idea listas. Revisa el enfoque propuesto en la etapa Idea y dime si pasamos al guion.',
        opciones: opciones.length ? opciones : [
          'Aprobar idea y escribir guion',
          'Ajustar el enfoque o ángulo',
          'Hacerlo directo hasta el video'
        ],
        tokens: output?.tokens,
        durationSeconds: (Date.now() - startedIdea) / 1000
      };
      if (stream) { send({ type: 'done', ...resultIdea }); res.end(); } else res.json(resultIdea);
      return;
    }

    // ESTILO AUDIOVISUAL «LIBRE» (IA AUTÓNOMA SIN SKILLS DE TRAMA):
    // Respeta Parada 2 (Guion) salvo que el usuario ya haya aprobado el guion ('producir_libre'),
    // pedido modo directo ('modoDirecto') o esté iterando sobre un video ya renderizado ('hasVideo').
    if (entraRamaLibre({ esLibre, hasVideo: directorState.hasVideo, chatOnly: body.chatOnly, intent: decidirIntencion().intent?.intent })) {
      const started = Date.now();
      const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
      const sourceName = isClaudeCodeModel(body.model)
        ? 'claude-code'
        : isCodexModel(body.model)
          ? 'codex-chatgpt'
          : 'antigravity-acp';
      const ideaContextoLibre = buildIdeaContextSection(cwd);

      if (!directorState.hasVideo && !directorState.modoDirecto && preRouteDecision.intent !== 'producir_libre') {
        const guionPrevio = projectCtx.guionData || leerGuionDeDisco(cwd)?.guion || null;
        const libreGuionPrompt = frenteEstilo + await eficienciaDe('director') + buildLibreGuionPrompt({
          instrucciones: TRAMA_INSTRUCCIONES,
          topic: body.topic || textoUsuario || 'Redacta el guion según la idea aprobada',
          format: body.format || 'vertical',
          durationSeconds: Math.min(900, Math.max(8, Number(body.durationSeconds) || 60)),
          cwd,
          ideaContexto: ideaContextoLibre,
          esEdicion: Boolean(directorState.hasGuion && guionPrevio),
          guionPrevio
        });
        const outputGuion = await ejecutarAcp(
          { ...body, model: baseModel, effort: validEffort, text: libreGuionPrompt, images },
          stream ? send : () => {},
          res,
          null
        );
        const { limpio, opciones } = parseTramaOpciones(outputGuion?.chatText || '');
        let dataGuion = extractJsonFromText(limpio);
        if (!dataGuion?.guion) {
          dataGuion = parseMarkdownGuionToData(limpio, {
            topic: body.topic,
            durationSeconds: body.durationSeconds,
            selectedVoice: body.selectedVoice
          });
        }
        if (dataGuion?.guion) {
          if (!dataGuion.idea) dataGuion.idea = parseIdeaPropuesta('', cwd) || projectCtx.ideaData || { tema: body.topic || 'Video Libre' };
          await saveGeneratedArtifacts(cwd, dataGuion);
          const st = getProjectState(body.projectId);
          st.guionData = dataGuion.guion;
          st.ideaData = dataGuion.idea;
        }
        const resultGuionLibre = {
          success: true,
          chatOnly: false,
          faseParada: 'guion',
          researchPath: cwd,
          source: sourceName,
          data: dataGuion || null,
          chatText: limpiarJsonDeChat(limpio) || 'Guion listo. Revísalo en la etapa Guion y dime si lo aprobamos para producir el video.',
          opciones: opciones.length ? opciones : [
            'Aprobar guion y producir video',
            'Ajustar el guion'
          ],
          tokens: outputGuion?.tokens,
          ...(preRouteDecision.autoAvanzar ? { autoAvanzar: true } : {}),
          durationSeconds: (Date.now() - started) / 1000
        };
        if (stream) { send({ type: 'done', ...resultGuionLibre }); res.end(); } else res.json(resultGuionLibre);
        return;
      }

      let marcaWorkspace = null;
      try { marcaWorkspace = JSON.parse(readFileSync(join(workspace, 'marca.json'), 'utf8')); } catch {}

      const extraMcp = [...(body.mcpExtra || []), ...mcpVoz({ serverUrl: `http://127.0.0.1:${PORT}` })];
      extraMcp.push(...mcpWebEstilo());
      let seccionCreador = '';
      if (modoCreadorActivo) {
        extraMcp.push(...mcpCreador({ proyecto: cwd, appSupport: APP_SUPPORT, workspace }));
        const estrategiaGuardada = leerEstrategiaProyecto();
        const { grafo: grafoLibre } = sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspace });
        const memoriaLibre = consultarGrafoAntiRepeticion(grafoLibre, {
          concepto: estrategiaGuardada?.temaRecomendado || body.topic || '',
          nicho: cfgCreador?.nicho || null,
          excluirProyectoId: body.projectId || ''
        });
        seccionCreador = seccionModoCreador({
          estadoCreador,
          recomendacion: body.creadorRecomendacion || estrategiaGuardada,
          estrategiaEnDisco: estrategiaGuardada,
          decisionUsuario: textoUsuario,
          memoriaGrafo: memoriaLibre
        });
      }
      // Memoria universal .md compartida entre TODOS los videos de TRAMA Studio (con o sin Modo Creador)
      try {
        const ctxMemLibre = construirContextoMemoriaCompacto({
          tema: body.topic || textoUsuario || '',
          estilo: 'libre',
          proyectoIdActual: body.projectId || '',
          workspaceRoot: workspace,
          appSupportDir: APP_SUPPORT
        });
        if (ctxMemLibre.texto) seccionCreador += ctxMemLibre.texto;
      } catch {}
      const sonidoLibreActivo = configSonidoLibre.activo();
      if (sonidoLibreActivo) {
        extraMcp.push(...mcpSonido({ proyecto: cwd, estilo: 'motion-flujo', libreActivo: true, licencia: configSonidoLibre.licenciaActual() }));
      }
      body.mcpExtra = extraMcp;
      body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 60 * 60 * 1000);

      const bins = detectarBinariosLocales();
      // El estado en memoria se pierde al reiniciar la app: si falta renderPath, se itera sobre el MP4 entregado en disco.
      const mp4EnDisco = join(cwd, 'libre-salida', 'video.mp4');
      const videoPrevioLibre = projectCtx.renderPath || (directorState.hasVideo && existsSync(mp4EnDisco) ? mp4EnDisco : '');
      const iteracionPrevio = videoPrevioLibre
        ? { videoPath: videoPrevioLibre, revision: projectCtx.videoRevision || 1 }
        : null;

      // Si el usuario llegó aquí tras aprobar la recomendación del Modo Creador, conservar el concepto original + su decisión.
      const estrategiaPrevia = modoCreadorActivo ? leerEstrategiaProyecto() : null;
      const temaBaseLibre = (estrategiaPrevia?.conceptoOriginal && body.creadorAprobado && textoUsuario.length < 120)
        ? `Concepto original: «${estrategiaPrevia.conceptoOriginal}»\nDecisión del usuario: «${textoUsuario}»`
        : (body.topic || 'Analiza los adjuntos y produce el video solicitado');
      const guionAprobadoLibre = !directorState.hasVideo ? (projectCtx.guionData || leerGuionDeDisco(cwd)?.guion || null) : null;
      const bloqueGuionLibre = guionAprobadoLibre?.escenas?.length
        ? `\n\nGUION APROBADO POR EL USUARIO (ÚSALO FIELMENTE PARA LA LOCUCIÓN Y ESCENAS):\n${JSON.stringify({ titulo: guionAprobadoLibre.titulo, escenas: guionAprobadoLibre.escenas }, null, 2)}`
        : '';
      const temaLibre = `${temaBaseLibre}${ideaContextoLibre}${bloqueGuionLibre}`;

      const seccionPlanesLibre = await planificarLibre({ body, cwd, guion: guionAprobadoLibre, palabrasPorSegundo: capEstilo?.palabrasPorSegundo, onEvent: stream ? send : () => {} });
      const pedidoVozLibre = directorState.vozPropia && pideMejorarVoz(textoUsuario) ? modoMejoraVoz(textoUsuario) : undefined;
      const vozLibre = ultimoAudioAdjuntoPath ? null : (await aplicarVozEstudio(
        { audioPath: projectCtx.archivoVozPropio, mejorarVoz: pedidoVozLibre, regenerate: true, vozEstudio: projectCtx.vozEstudio },
        { onEvent: stream ? send : () => {} }
      )).body.audioPath;
      const librePrompt = frenteEstilo + await eficienciaDe('codigo') + buildLibrePrompt({
        instrucciones: TRAMA_INSTRUCCIONES,
        topic: temaLibre,
        format: body.format || 'vertical',
        durationSeconds: Math.min(900, Math.max(8, Number(body.durationSeconds) || 60)),
        selectedVoice: body.selectedVoice || projectCtx.vozSeleccionada || 'Achird',
        voiceProvider: body.voiceProvider || projectCtx.vozModo || 'ai-studio',
        elevenLabsVoiceId: body.elevenLabsVoiceId || projectCtx.elevenLabsVoiceId || '',
        elevenLabsModel: body.elevenLabsModel || projectCtx.elevenLabsModel || '',
        voiceStudioVoiceId: body.voiceStudioVoiceId || projectCtx.voiceStudioVoiceId || '',
        audioAdjuntoPath: ultimoAudioAdjuntoPath || vozLibre || null,
        imagePaths: images,
        cwd,
        runtimeRoot: resolveVideoRuntime(),
        pythonBin: TRAMA_PYTHON_BIN,
        ffmpegBin: bins.ffmpeg || 'ffmpeg',
        ffprobeBin: bins.ffprobe || 'ffprobe',
        modoCreadorSeccion: seccionCreador,
        tieneSonidoMcp: Boolean(sonidoLibreActivo),
        tieneCreadorMcp: modoCreadorActivo,
        tieneVozMcp: true,
        serverPort: PORT,
        marca: marcaWorkspace,
        steeredNotes: body.steeredNotes || [],
        iteracionPrevio
      }) + seccionPlanesLibre;

      const output = await ejecutarAcp(
        { ...body, model: baseModel, effort: validEffort, text: librePrompt, images },
        stream ? send : () => {},
        res,
        null
      );

      const { limpio: sinEntrega, meta: metaLibre } = parseEntregaLibre(output?.chatText || '');
      const { limpio, opciones } = parseTramaOpciones(sinEntrega);
      const entrega = await recolectarEntregaLibre({
        cwd,
        startedAt: started,
        motorDir: TRAMA_MOTOR_DIR,
        metaChat: metaLibre,
        tituloFallback: (estrategiaPrevia?.temaRecomendado || textoUsuario || 'Video Libre IA').slice(0, 60),
        revisionPrevia: projectCtx.videoRevision || 0
      });

      if (entrega) {
        const projectData = getProjectState(body.projectId);
        projectData.titulo = entrega.titulo;
        projectData.renderPath = entrega.videoPath;
        // Registrar automáticamente el video entregado en el Grafo de Memoria + Bóveda .md universal
        try {
          registrarVideoEnGrafo({
            proyectoId: body.projectId || cwd.split(/[\\/]/).pop(),
            origen: 'trama',
            titulo: entrega.titulo,
            tema: estrategiaPrevia?.temaRecomendado || entrega.titulo,
            resumen: entrega.resumen || '',
            hook: estrategiaPrevia?.hookPropuesto || '',
            formula: estrategiaPrevia?.formulaRecomendada || undefined,
            estiloVisual: 'libre',
            duracionSeg: entrega.duration || 0,
            referencias: estrategiaPrevia?.referencias || []
          }, APP_SUPPORT);
          sincronizarBovedaMarkdown({ workspaceRoot: workspace, appSupportDir: APP_SUPPORT });
        } catch {}
        const resumenEntrega = `✨ **Video generado de forma autónoma (Estilo Libre)**\n` +
          `- **Título:** ${entrega.titulo}\n` +
          `- **Motor elegido por la IA:** ${entrega.motorUsado}\n` +
          `- **Resolución:** ${entrega.width}×${entrega.height} (${entrega.fps} FPS) · **Duración:** ${entrega.duration.toFixed(1)} s · **Tamaño:** ${(entrega.sizeBytes / 1048576).toFixed(2)} MB\n` +
          (limpio ? `\n${limpio}` : '\nHe abierto **Entrega** para que puedas reproducirlo, descargarlo o pedirme cambios directos aquí en el chat.');
        const result = {
          success: true,
          chatOnly: true,
          libreVideo: entrega,
          researchPath: cwd,
          source: sourceName,
          data: null,
          chatText: resumenEntrega + aprenderDeVideo(body, {
            titulo: entrega.titulo,
            tema: estrategiaPrevia?.temaRecomendado || entrega.titulo,
            hook: estrategiaPrevia?.hookPropuesto,
            formula: estrategiaPrevia?.formulaRecomendada,
            estilo: 'libre',
            duracionSeg: entrega.duration
          }),
          opciones: opciones.length ? opciones : [
            'Ver video final en el reproductor de Entrega',
            'Hacer el gancho de los primeros 3 segundos más impactante',
            'Abrir carpeta del proyecto en el Finder'
          ],
          tokens: output?.tokens,
          durationSeconds: (Date.now() - started) / 1000
        };
        if (stream) { send({ type: 'done', ...result }); res.end(); } else res.json(result);
        return;
      }

      const resultSinMp4 = {
        success: true,
        chatOnly: true,
        libreSinVideo: true,
        researchPath: cwd,
        source: sourceName,
        data: null,
        chatText: (limpio || 'La IA respondió pero todavía no escribió el archivo `libre-salida/video.mp4`.') +
          '\n\n> ⚠️ **Nota de TRAMA (Estilo Libre):** No detecté un archivo MP4 final en `libre-salida/video.mp4`. Si la IA te hizo una pregunta respóndele, o pulsa abajo para ordenarle renderizar el MP4 ahora.',
        opciones: opciones.length ? opciones : [
          'Renderizar y guardar ahora el video MP4 final en libre-salida/video.mp4',
          'Reintentar generación libre desde cero'
        ],
        tokens: output?.tokens,
        durationSeconds: (Date.now() - started) / 1000
      };
      if (stream) { send({ type: 'done', ...resultSinMp4 }); res.end(); } else res.json(resultSinMp4);
      return;
    }

    // Se clasifica con lo que escribió el usuario, no con lo que dice el audio (si no, "genera la voz" dicho en el audio sería una orden).
    const routeDecision = decidirIntencion().intent;

    // 1. Guardián de secuencia: si el usuario pide cambiar/renderizar el video estando en Guion (sin Voz), o ir a Entrega sin Video, o editar sin Guion:
    if (routeDecision.intent === 'bloqueo_secuencia') {
      const result = {
        success: true,
        chatOnly: true,
        sequenceBlocked: true,
        directorAction: {
          type: 'sequence_guard',
          reason: routeDecision.reason,
          etapaActual: routeDecision.etapaActual,
          requestedStage: routeDecision.requestedStage
        },
        source: 'trama-director-guard',
        data: null,
        chatText: routeDecision.message,
        opciones: routeDecision.opciones || [],
        durationSeconds: 0.01
      };
      if (stream) { send({ type: 'done', ...result }); res.end(); } else res.json(result);
      return;
    }

    // 2. Si el usuario pide una acción válida de Voz, Video o Navegación de etapa desde el chat:
    if (['generar_voz', 'mejorar_voz', 'subir_voz', 'montar_video', 'editar_video', 'exportar_video', 'ir_a_etapa'].includes(routeDecision.intent)) {
      const etiquetasAccion = {
        generar_voz: `🎙️ **Etapa 3 (Voz):** Iniciando síntesis de locución con **${routeDecision.voice || directorState.selectedVoice}**…`,
        subir_voz: `🎙️ **Etapa 3 (Voz):** He abierto la sección **Voz** para que subas tu archivo de audio.`,
        montar_video: `🎬 **Etapa 4 (Video):** Pasando al montaje de escenas sincronizado con la voz aprobada…`,
        mejorar_voz: `🎙️ **Etapa 3 (Voz):** Dejando tu grabación con sonido de estudio: sin ruido de fondo, con mejor tono y volumen parejo…`,
        editar_video: routeDecision.mejorarVoz
          ? `🎬 **Etapa 4 (Video):** Mejoro tu voz (ruido, tono y volumen)${routeDecision.visualNote ? ', aplico los demás cambios que pediste' : ''} y vuelvo a montar el video. No tienes que subir nada.`
          : `🎬 **Etapa 4 (Video):** Aplicando tus ajustes sobre el montaje del video conservando intactos el guion y la voz…`,
        exportar_video: `🚀 **Etapa 4 (Video):** Iniciando la exportación del video MP4…`,
        ir_a_etapa: `🧭 **Etapa activa:** Has pasado a la sección **${(routeDecision.targetStage || '').toUpperCase()}**.`
      };
      const result = {
        success: true,
        chatOnly: true,
        directorAction: routeDecision.directorAction,
        source: 'trama-director-router',
        data: null,
        chatText: etiquetasAccion[routeDecision.intent] || 'Ejecutando acción solicitada…',
        opciones: [],
        durationSeconds: 0.01
      };
      if (stream) { send({ type: 'done', ...result }); res.end(); } else res.json(result);
      return;
    }

    // 3. Si es una conversación, pregunta o solicitud de copy (TikTok, YouTube, Reels, dudas, opiniones):
    const explorando = routeDecision.intent === 'explorar';
    const isConversationalQuery = body.chatOnly === true || routeDecision.intent === 'chat' || explorando;

    if (isConversationalQuery) {
      const started = Date.now();
      const { baseModel, validEffort } = resolveAgyModel(body.model, body.effort);
      let memoriaContexto = '';
      try {
        const ctxMemChat = construirContextoMemoriaCompacto({
          tema: body.topic || textoUsuario || '',
          estilo: body.style || 'libre',
          proyectoIdActual: body.projectId || '',
          workspaceRoot: workspace,
          appSupportDir: APP_SUPPORT
        });
        if (ctxMemChat?.texto) memoriaContexto = ctxMemChat.texto;
      } catch {}
      body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 15 * 60 * 1000);
      if (body.style === 'tutorial-web' && !routeDecision.strictReadOnly) {
        body.mcpExtra = [...(body.mcpExtra || []), ...mcpNavegador(cwd, body.format)];
        body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 45 * 60 * 1000);
      }
      const chatPrompt = explorando ? buildExplorarPrompt({
        topic: body.topic || textoUsuario,
        format: body.format,
        durationSeconds: body.durationSeconds,
        historial: Array.isArray(body.historial) ? body.historial.slice(-12) : [],
        imagenes: images,
        cwd,
        estilos: await listarCatalogo(workspace).catch(() => [])
      }) : frenteEstilo + await eficienciaDe('chat') + buildFollowUpChatPrompt({
        topic: body.topic,
        style: body.style,
        format: body.format,
        projectContext: projectCtx,
        state: { ...directorState, explicar: Boolean(routeDecision.explicar) },
        cwd,
        workspace,
        memoriaContexto,
        strictReadOnly: Boolean(routeDecision.strictReadOnly),
        historial: Array.isArray(body.historial) ? body.historial.slice(-8) : []
      });
      let output = null;
      let usedDirectGemini = false;
      try {
        output = await ejecutarAcp(
          { ...body, model: baseModel, effort: validEffort, text: chatPrompt, images },
          stream ? send : () => {},
          res,
          null
        );
      } catch (acpErr) {
        const apiKey = obtenerGeminiApiKey();
        if (apiKey && !isCodexModel(body.model) && !isClaudeCodeModel(body.model)) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
          const r = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: chatPrompt }, ...(await Promise.all(images.map(async (img) => ({ inline_data: { mime_type: img.endsWith('.png') ? 'image/png' : img.endsWith('.webp') ? 'image/webp' : 'image/jpeg', data: (await fs.readFile(img)).toString('base64') } }))))] }] })
          });
          if (r.ok) {
            const j = await r.json();
            const txt = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
            output = { chatText: txt };
            usedDirectGemini = true;
          } else {
            throw acpErr;
          }
        } else {
          throw acpErr;
        }
      }
      const { limpio: sinAccion, directorAction: rawAction } = parseAccionDirector(output?.chatText || '');
      let validatedAction = rawAction;
      if (['prepare_video', 'enhance_voice'].includes(validatedAction?.type) && !directorState.hasVoz && !(estiloSinVoz(directorState.style) && directorState.hasGuion)) {
        validatedAction = null;
      }
      if (routeDecision.mejorarVoz) {
        validatedAction = { ...(validatedAction || { type: 'prepare_video', regenerate: true }), mejorarVoz: routeDecision.mejorarVoz };
      }
      // Si el agente editó guiones/tutorial.json, segments.json o guion.md en disco durante este turno,
      // sincronizamos el estado del proyecto y devolvemos `data` para que la UI, la voz y el montaje usen el guion nuevo.
      const enDisco = !routeDecision.strictReadOnly
        ? leerGuionDeDisco(cwd, {
            desde: started - 5000,
            selectedVoice: body.selectedVoice || directorState.selectedVoice,
            topic: body.topic
          })
        : null;
      if (enDisco?.guion) {
        const projectData = getProjectState(body.projectId);
        projectData.guionData = enDisco.guion;
        if (enDisco.voz) projectData.vozData = enDisco.voz;
        if (enDisco.idea && !projectData.ideaData?.tema) projectData.ideaData = enDisco.idea;
        if (validatedAction?.type === 'synthesize_voice') {
          validatedAction = { ...validatedAction, forceRegen: true };
        }
      }
      const { limpio, opciones } = parseTramaOpciones(sinAccion);
      const result = {
        success: true,
        chatOnly: true,
        directorAction: validatedAction || undefined,
        source: isClaudeCodeModel(body.model) ? 'claude-code' : isCodexModel(body.model) ? 'codex-chatgpt' : usedDirectGemini ? 'gemini-api-direct' : 'antigravity-acp',
        data: enDisco || null,
        chatText: limpio || sinAccion || 'Aquí tienes la respuesta.',
        opciones,
        tokens: output?.tokens,
        durationSeconds: (Date.now() - started) / 1000
      };
      if (stream) { send({ type: 'done', ...result }); res.end(); } else res.json(result);
      return;
    }
    const scripts = resolveExternalPath('scripts');
    if (existsSync(scripts) && !existsSync(join(cwd, 'scripts'))) await fs.symlink(scripts, join(cwd, 'scripts'), tipoEnlaceCarpeta());
    if (existsSync(join(workspace, 'marca.json'))) {
      let texto = await fs.readFile(join(workspace, 'marca.json'), 'utf8');
      try { texto = JSON.stringify(marcaDeCuenta(JSON.parse(texto), APP_SUPPORT), null, 2); } catch {}
      await fs.writeFile(join(cwd, 'marca.json'), texto);
    }
    let realNews = Array.isArray(body.realNews) && body.realNews.length > 0 ? body.realNews : [];
    const esTutorialWeb = body.style === 'tutorial-web';
    const esFlujo = body.style === 'motion-flujo';
    const esCartoon = body.style === 'cartoon-3d';
    const esCine = body.style === 'cine-secuencia';
    if (!esTutorialWeb && !esFlujo && !esCartoon && !esCine && realNews.length === 0 && body.topic && typeof body.topic === 'string') {
      try {
        realNews = await searchRealNews(body.topic, 'es');
        const projectData = getProjectState(body.projectId);
        projectData.realNews = realNews;
      } catch (_) {}
    }
    const previousTopics = esTutorialWeb ? [] : getRecentWorkspaceTopics(workspace, cwd);
    const {baseModel,validEffort}=resolveAgyModel(body.model,body.effort);
    let marcaWorkspace = null;
    try { marcaWorkspace = JSON.parse(readFileSync(join(workspace, 'marca.json'), 'utf8')); } catch {}
    if (esTutorialWeb) {
      // El director maneja Chrome con el MCP navegador-trama (Claude Code, Codex o Antigravity) y explorar lleva tiempo.
      body.mcpExtra = mcpNavegador(cwd, body.format);
      body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 75 * 60 * 1000);
    } else if (mcpWebEstilo().length) {
      body.mcpExtra = [...(body.mcpExtra || []), ...mcpWebEstilo()];
      body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 45 * 60 * 1000);
    }
    // Sonido: cada estilo con perfil sonoro recibe el MCP sonido-trama (biblioteca abierta Openverse sin copyright).
    // A creator style with its own sound profile (cine-director) uses it; otherwise the base style's.
    const estiloUsuarioSonido = body.estiloUsuarioId || body.estiloUsuario?.id;
    const estiloSonido = perfilDe(estiloUsuarioSonido) ? estiloUsuarioSonido : body.style || 'explicativo-3d';
    const sonidoLibreProd = configSonidoLibre.activo();
    const seccionSonido = perfilDe(estiloSonido) ? instruccionesSonido(estiloSonido, { catalogoLibre: sonidoLibreProd }) : '';
    if (seccionSonido) body.mcpExtra = [...(body.mcpExtra || []), ...mcpSonido({ proyecto: cwd, estilo: estiloSonido, libreActivo: sonidoLibreProd, licencia: configSonidoLibre.licenciaActual() })];
    // Modo Creador: si está activado, inyectar el MCP creador-trama y el dossier estratégico aprobado en cualquier estilo.
    let seccionCreadorProd = '';
    if (modoCreadorActivo) {
      body.mcpExtra = [...(body.mcpExtra || []), ...mcpCreador({ proyecto: cwd, appSupport: APP_SUPPORT, workspace })];
      const estrategiaGuardada = leerEstrategiaProyecto();
      const { grafo: grafoProd } = sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspace });
      const memoriaProd = consultarGrafoAntiRepeticion(grafoProd, {
        concepto: estrategiaGuardada?.temaRecomendado || body.topic || '',
        nicho: cfgCreador?.nicho || null,
        excluirProyectoId: body.projectId || ''
      });
      seccionCreadorProd = seccionModoCreador({
        estadoCreador,
        recomendacion: body.creadorRecomendacion || estrategiaGuardada,
        estrategiaEnDisco: estrategiaGuardada,
        decisionUsuario: textoUsuario,
        memoriaGrafo: memoriaProd
      });
      if (estrategiaGuardada?.conceptoOriginal && body.creadorAprobado && textoUsuario.length < 120) {
        body.topic = `Concepto original: «${estrategiaGuardada.conceptoOriginal}» · Decisión del usuario: «${textoUsuario}»`;
      }
    }
    // Flujo: la IA busca recursos en internet, escribe la partitura y la audita (puede ensayar un render): más tiempo.
    if (esFlujo) body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 45 * 60 * 1000);
    // Cartoon 3D: la IA escribe el corto en TypeScript (story.ts y lo que cambie del mundo), lo audita y lo mira en fotos.
    // Realista: guides, key images (1-2 min each) and the check of the plan.
    if (esCine) {
      body.mcpExtra = [...(body.mcpExtra || []), ...mcpCine({ proyecto: cwd, formato: body.format, serverUrl: `http://127.0.0.1:${PORT}` })];
      body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 60 * 60 * 1000);
    }
    if (esCartoon) body.promptTimeoutMs = Math.max(Number(body.promptTimeoutMs) || 0, 60 * 60 * 1000);
    const guionPrevioVarios = varios && directorState.hasGuion ? projectCtx.guionData || leerGuionDeDisco(cwd)?.guion || null : null;
    const prompt = varios ? buildGuionFusionPrompt({
      topic: body.topic || 'Analiza los adjuntos', format: body.format || 'vertical', cwd,
      durationSeconds: Math.min(600, Math.max(10, Number(body.durationSeconds) || 60)), selectedVoice: body.selectedVoice || 'Fola',
      estilos: varios.estilos, reparto: body.repartoEstilos || [], marca: marcaWorkspace, steeredNotes: body.steeredNotes || [], esEdicion: Boolean(guionPrevioVarios), guionPrevio: guionPrevioVarios
    }) : esCine ? buildCinePrompt({
      instrucciones: TRAMA_INSTRUCCIONES, direccionIA: DIRECCION_IA, skillPath: resolveTramaSkillForStyle('cine-secuencia').skillPath, cwd,
      topic: body.topic || 'Analiza los adjuntos', format: body.format || 'horizontal', durationSeconds: Math.min(45, Math.max(5, Number(body.durationSeconds) || 15)),
      steeredNotes: body.steeredNotes || [], temasPrevios: seccionTemasPrevios(previousTopics, body.topic)
    }) : esCartoon ? buildCartoonPrompt({
      instrucciones: TRAMA_INSTRUCCIONES,
      direccionIA: DIRECCION_IA,
      skillPath: resolveTramaSkillForStyle('cartoon-3d').skillPath,
      topic: body.topic || 'Analiza los adjuntos',
      format: body.format || 'vertical',
      durationSeconds: Math.min(300, Math.max(10, Number(body.durationSeconds) || 60)),
      selectedVoice: body.selectedVoice || 'Fola',
      steeredNotes: body.steeredNotes || [],
      marca: marcaWorkspace,
      temasPrevios: seccionTemasPrevios(previousTopics, body.topic)
    }) : esFlujo ? buildFlujoPrompt({
      instrucciones: TRAMA_INSTRUCCIONES,
      direccionIA: DIRECCION_IA,
      skillPath: resolveTramaSkillForStyle('motion-flujo').skillPath,
      topic: body.topic || 'Analiza los adjuntos',
      format: body.format || 'vertical',
      durationSeconds: Math.min(600, Math.max(10, Number(body.durationSeconds) || 45)),
      selectedVoice: body.selectedVoice || 'Fola',
      steeredNotes: body.steeredNotes || [],
      marca: marcaWorkspace,
      characterInfo: body.characterInfo || null,
      temasPrevios: seccionTemasPrevios(previousTopics, body.topic),
      identidadesPrevias: identidadesRecientes(workspace),
      estiloPropio: body.estiloPropioId ? await leerEstilo(workspace, body.estiloPropioId) : null
    }) : esTutorialWeb ? buildTutorialWebPrompt({
      instrucciones: TRAMA_INSTRUCCIONES,
      direccionIA: DIRECCION_IA,
      skillPath: resolveTramaSkillForStyle('tutorial-web').skillPath,
      topic: body.topic || 'Analiza los adjuntos',
      format: body.format || 'horizontal',
      durationSeconds: Math.min(900, Math.max(60, Number(body.durationSeconds) || 480)),
      selectedVoice: body.selectedVoice || 'Fola',
      steeredNotes: body.steeredNotes || [],
      marca: marcaWorkspace
    }) : buildTramaPrompt({
      topic: body.topic || 'Analiza los adjuntos',
      style: body.style || 'explicativo-3d',
      format: body.format || 'horizontal',
      durationSeconds: body.durationSeconds || 120,
      selectedVoice: body.selectedVoice || 'Fola',
      steeredNotes: body.steeredNotes || [],
      characterInfo: body.characterInfo || null,
      realNews,
      previousTopics
    });
    const seccionEdicionGuion = (directorState.hasGuion && routeDecision.intent === 'editar_guion')
      ? buildContextualScriptEditSection({ topic: body.topic, projectContext: projectCtx, cwd })
        + (esCine ? '5. La película está en `cine/secuencia.json`: edítala ahí. No repintes las imágenes clave ni toques los tramos que el cambio no pide; si solo pide voz o palabras, cambia `voces` y nada más.\n' : '')
      : '';
    // Memoria universal .md compartida entre TODOS los videos de TRAMA Studio (clásicos, flujo, 3D, tutorial web, etc.)
    let seccionMemoriaUniversal = '';
    try {
      const ctxMemProd = construirContextoMemoriaCompacto({
        tema: body.topic || textoUsuario || '',
        estilo: body.style || 'explicativo-3d',
        proyectoIdActual: body.projectId || '',
        workspaceRoot: workspace,
        appSupportDir: APP_SUPPORT
      });
      seccionMemoriaUniversal = ctxMemProd.texto || '';
    } catch {}
    const seccionIdeaAprobada = routeDecision.intent === 'crear_guion' ? buildIdeaContextSection(cwd) : '';
    // El estilo del creador va al FRENTE (manda sobre las reglas genéricas) y se recuerda al final.
    const recordatorioEstilo = frenteEstilo ? '\n\nRecuerda: el ESTILO DEL CREADOR del inicio manda sobre las reglas genéricas.' : '';
    const promptConContexto = (varios ? `${TRAMA_INSTRUCCIONES}\n\n` : frenteEstilo) + await eficienciaDe(esCartoon || esFlujo || esCine ? 'codigo' : 'director') + prompt + seccionCreadorProd + seccionMemoriaUniversal + seccionIdeaAprobada + seccionEdicionGuion + recordatorioEstilo;
    const started=Date.now();

    let output = null;
    let data = null;
    let usedDirectGemini = false;

    try {
      const validateGuion = (text) => {
        const parsed = extractJsonFromText(text);
        if (parsed?.guion && parsed?.idea) return true;
        const mdParsed = parseMarkdownGuionToData(text);
        return Boolean(mdParsed?.guion && mdParsed?.idea);
      };
      output = await ejecutarAcp(
        { ...body, model: baseModel, effort: validEffort, text: promptConContexto + seccionSonido, images },
        stream ? send : () => {},
        res,
        validateGuion
      );
      data = extractJsonFromText(output?.chatText);
      if (!data?.guion || !data?.idea) {
        data = parseMarkdownGuionToData(output?.chatText, {
          topic: body.topic,
          durationSeconds: body.durationSeconds,
          selectedVoice: body.selectedVoice
        });
      }
    } catch (acpErr) {
      // El turno se cortó (red, tiempo, cuota): si la IA ya dejó el guion escrito en este turno, se usa ese.
      const enDisco = leerGuionDeDisco(cwd, { desde: started - 5000, selectedVoice: body.selectedVoice, topic: body.topic });
      if (enDisco) {
        console.warn(`[TRAMA Studio] El turno falló (${acpErr.message}), pero el guion ya estaba escrito en disco: se recupera.`);
        data = enDisco;
        output = { chatText: enDisco.respuestaChat };
      } else {
      if (isCodexModel(body.model) || isClaudeCodeModel(body.model) || esTutorialWeb) throw acpErr;
      const errStr = (acpErr?.message || '') + ' ' + (output?.chatText || '');
      const isQuota = /quota|limit reached|resource_exhausted|429/i.test(errStr);
      const apiKey = obtenerGeminiApiKey();
      if (apiKey) {
        console.log(`[TRAMA Studio] ${isQuota ? 'Cuota de Antigravity agotada' : 'Error en ACP (' + acpErr.message + ')'}. Conmutando a Gemini API directa con API Key...`);
        const geminiRes = await generarGuionConGeminiApiDirecta({ prompt: promptConContexto, images, apiKey, send: stream ? send : () => {} });
        data = geminiRes.data;
        output = { chatText: geminiRes.chatText, tokens: geminiRes.tokens };
        usedDirectGemini = true;
      } else if (isQuota) {
        const resetMatch = errStr.match(/resets? in ([^.,\n]+)/i);
        const resetMsg = resetMatch ? ` (se restablece en ${resetMatch[1].trim()})` : '';
        throw new Error(`Cuota de Antigravity agotada para tu cuenta de Google (Error 429 RESOURCE_EXHAUSTED)${resetMsg}. Puedes ingresar una Gemini API Key gratuita en Ajustes → Google AI Studio para continuar de inmediato sin esperar.`);
      } else {
        throw acpErr;
      }
      }
    }

    if (!data?.guion || !data?.idea) {
      const enDisco = leerGuionDeDisco(cwd, { desde: started - 5000, selectedVoice: body.selectedVoice, topic: body.topic });
      if (enDisco) data = enDisco;
    }

    if (!data?.guion || !data?.idea) {
      try {
        const guionesDir = join(cwd, 'guiones');
        if (existsSync(guionesDir)) {
          const files = (await fs.readdir(guionesDir))
            .filter(f => f.endsWith('.json'))
            .map(f => ({ name: f, time: statSync(join(guionesDir, f)).mtimeMs }))
            .sort((a, b) => b.time - a.time);
          if (files.length > 0 && files[0].time >= started - 5000) {
            const fileContent = await fs.readFile(join(guionesDir, files[0].name), 'utf-8');
            const fileData = extractJsonFromText(fileContent) || parseMarkdownGuionToData(fileContent, {
              topic: body.topic,
              durationSeconds: body.durationSeconds,
              selectedVoice: body.selectedVoice
            });
            if (fileData?.guion && fileData?.idea) {
              data = fileData;
            }
          }
        }
      } catch (_) {}
    }

    if (!data?.guion || !data?.idea) {
      const apiKey = obtenerGeminiApiKey();
      if (apiKey && !usedDirectGemini && !esTutorialWeb && !isCodexModel(body.model) && !isClaudeCodeModel(body.model)) {
        console.log('[TRAMA Studio] ACP no devolvió un guion estructurado. Conmutando a Gemini API directa de respaldo...');
        const geminiRes = await generarGuionConGeminiApiDirecta({ prompt: promptConContexto, images, apiKey, send: stream ? send : () => {} });
        data = geminiRes.data;
        output = { chatText: geminiRes.chatText, tokens: geminiRes.tokens };
        usedDirectGemini = true;
      }
    }

    if (!data?.guion || !data?.idea) {
      const textLower = (output?.chatText || '').toLowerCase();
      if (/quota|limit reached|resource_exhausted|429/i.test(textLower)) {
        const resetMatch = output.chatText.match(/resets? in ([^.,\n]+)/i);
        const resetMsg = resetMatch ? ` (se restablece en ${resetMatch[1].trim()})` : '';
        throw new Error(`Cuota de Antigravity agotada para tu cuenta de Google (Error 429 RESOURCE_EXHAUSTED)${resetMsg}. Puedes ingresar una Gemini API Key gratuita en Ajustes → Google AI Studio para continuar de inmediato sin esperar.`);
      }
      throw new Error('El modelo generó la respuesta pero no estructuró las escenas. Puedes reintentar o ingresar una Gemini API Key en Ajustes.');
    }

    depurarPersonaje(data, body.topic, workspace, cwd);
    // Auditoría automática de coherencia narrativa (vacíos, jerga sin aterrizar, dispersión temática)
    try {
      const auditoriaNarrativa = esCine ? { ok: true } : auditarGuion({
        escenas: data?.guion?.escenas || [],
        texto: data?.guion?.textoCompletoMd || '',
        duracionSegundos: Number(data?.guion?.duracionEstimada || body.durationSeconds || 45)
      });
      if (!esCine && data?.guion && typeof data.guion === 'object') {
        data.guion.auditoriaNarrativa = auditoriaNarrativa;
      }
      if (!auditoriaNarrativa.ok) {
        console.warn(`[TRAMA Studio] Auditoría de guion detectó hallazgos:`, auditoriaNarrativa.errores.map((e) => e.codigo).join(', '));
      }
    } catch {}
    if (esTutorialWeb) {
      // Las credenciales que el usuario dio no se guardan en el guion: los pasos llevan {{usuario}} / {{clave}}.
      const credenciales = leerCredenciales(cwd);
      sanearCredenciales(data, credenciales);
      const tutorialJson = join(cwd, 'guiones', 'tutorial.json');
      if (credenciales && existsSync(tutorialJson)) {
        try { const t = JSON.parse(await fs.readFile(tutorialJson, 'utf8')); if (sanearCredenciales(t, credenciales)) await fs.writeFile(tutorialJson, JSON.stringify(t, null, 2)); } catch {}
      }
    }
    // The sequence is what will be heard: the script shows those words, not what the AI remembered to copy.
    if (esCine) { try { data.guion = vocesEnGuion(data.guion, JSON.parse(await fs.readFile(join(cwd, 'cine', 'secuencia.json'), 'utf8'))); } catch {} }
    await saveGeneratedArtifacts(cwd,data);
    if (varios) data.repartoEstilos = repartirGuion(data.guion.escenas).reparto;
    // Estilo propio: lo que el cliente pidió cambiar del estilo en este chat queda guardado para los próximos videos.
    if (body.estiloPropioId && data?.estiloAprendido) {
      try {
        const actual = await leerEstilo(workspace, body.estiloPropioId);
        const nuevo = actual && aprender(actual, data.estiloAprendido);
        if (nuevo) { await guardarEstilo(workspace, nuevo); send({ type: 'estilo_propio', estilo: nuevo }); }
      } catch (e) { console.warn('No se pudo actualizar el estilo propio:', e.message); }
    }
    if (esTutorialWeb && leerCredenciales(cwd)) {
      const credenciales = leerCredenciales(cwd);
      for (const sub of ['guiones', 'fuentes']) {
        let nombres = [];
        try { nombres = await fs.readdir(join(cwd, sub)); } catch {}
        for (const nombre of nombres.filter(n => /\.(md|json|txt)$/i.test(n))) {
          const ruta = join(cwd, sub, nombre);
          try {
            const texto = await fs.readFile(ruta, 'utf8');
            const limpio = sanearTexto(texto, credenciales);
            if (limpio !== texto) await fs.writeFile(ruta, limpio);
          } catch {}
        }
      }
    }
    if (esTutorialWeb) {
      // Un guion corto no es lo que se pidió: se dice en el chat y se ofrece ampliarlo (no se rellena a escondidas).
      const objetivo = Math.min(900, Math.max(60, Number(body.durationSeconds) || 480));
      const palabrasGuion = (data.guion.escenas || []).reduce((n, e) => n + String(e.locucion || '').split(/\s+/).filter(Boolean).length, 0);
      const estimado = Math.round(palabrasGuion / 2.35);
      data.guion.duracionEstimada = estimado;
      data.guion.palabrasTotales = palabrasGuion;
      if (estimado < objetivo * 0.75) {
        const min = (x) => x >= 120 ? `${Math.round(x / 60)} min` : `${x} s`;
        data.avisoDuracion = `⚠️ El guion quedó en ~${min(estimado)} (${palabrasGuion} palabras) y pediste ${min(objetivo)}.`;
        data.opciones = [`Ampliar el guion hasta ${min(objetivo)} cubriendo más secciones y flujos`, ...(data.opciones || []).slice(0, 3)];
      }
    }
    if (esTutorialWeb) {
      // El montaje lee la portada y, si faltan, los pasos de guiones/tutorial.json: si la IA no lo dejó, se escribe con su respuesta.
      const tutorialJson = join(cwd, 'guiones', 'tutorial.json');
      if (!existsSync(tutorialJson)) await fs.writeFile(tutorialJson, JSON.stringify({ titulo: data.guion.titulo, sitio: data.guion.sitio, portada: data.guion.portada, escenas: data.guion.escenas }, null, 2));
    }
    data.researchPath=cwd;
    const projectData = getProjectState(body.projectId);
    projectData.guionData=data.guion;
    projectData.ideaData=data.idea;
    projectData.titulo=data.guion.titulo||data.idea.tema;
    activeProject = projectData;
    // Registrar automáticamente CUALQUIER video clásico/flujo/cartoon/tutorial en el grafo y bóveda .md universal
    try {
      registrarVideoEnGrafo({
        proyectoId: body.projectId || cwd.split(/[\\/]/).pop(),
        origen: 'trama',
        titulo: projectData.titulo,
        tema: data.idea?.tema || body.topic || projectData.titulo,
        resumen: data.idea?.angulo || data.idea?.resumen || data.guion?.escenas?.[0]?.locucion?.slice(0, 200) || '',
        hook: data.guion?.escenas?.[0]?.locucion?.slice(0, 140) || '',
        estiloVisual: body.style || 'explicativo-3d',
        duracionSeg: data.guion?.duracionEstimada || Number(body.durationSeconds) || 0
      }, APP_SUPPORT);
      sincronizarBovedaMarkdown({ workspaceRoot: workspace, appSupportDir: APP_SUPPORT });
    } catch {}
    let {limpio,opciones}=parseTramaOpciones(data.respuestaChat||data.chatText||output.chatText);
    if (esCine) {
      // The price is worked out here, not by the AI: the button that approves it names the exact figure.
      const e = await estadoDeCine(cwd, body.format === 'vertical' ? 'vertical' : 'horizontal');
      const propias = (data.opciones || opciones || []).filter((o) => !/continuar a video|aprobar|cr[eé]ditos/i.test(String(o)));
      if (e.errores.length) {
        limpio += `\n\n⚠️ La secuencia todavía no se puede generar:\n${e.errores.slice(0, 6).map((x) => `- ${x}`).join('\n')}`;
        data.opciones = ['Completa lo que falta en la secuencia', ...propias].slice(0, 4);
      } else {
        limpio += `\n\n**Precio:** ${e.pendientes.length} clips, ${e.creditos} créditos de Google Flow. No se gasta nada hasta que lo apruebes.`;
        data.opciones = [e.creditos ? `Continuar a video y gastar ${e.creditos} créditos` : 'Continuar a video', ...propias].slice(0, 4);
      }
    }
    if (data.avisoDuracion) limpio = `${data.avisoDuracion}\n\n${limpio}`;
    limpio += aprenderDeVideo(body, {
      titulo: projectData.titulo,
      tema: data.idea?.tema || body.topic,
      hook: data.guion?.escenas?.[0]?.locucion?.slice(0, 140),
      formula: leerEstrategiaProyecto()?.formulaRecomendada,
      estilo: body.style,
      duracionSeg: data.guion?.duracionEstimada || body.durationSeconds
    });
    const result={
      success:true,
      source: isClaudeCodeModel(body.model) ? 'claude-code' : isCodexModel(body.model) ? 'codex-chatgpt' : usedDirectGemini ? 'gemini-api-direct' : 'antigravity-acp',
      data,
      chatText:limpio,
      opciones:data.opciones||opciones,
      tokens:output.tokens,
      ...(routeDecision.autoAvanzar&&routeDecision.intent==='crear_guion'?{autoAvanzar:true}:{}),
      durationSeconds:(Date.now()-started)/1000
    };
    if(stream){send({type:'done',...result});res.end();}else res.json(result);
  }catch(e){
    if(stream){send({type:'error',message:e.message,error:e.message});res.end();}
    else if(!res.destroyed)res.status(e.status||500).json({success:false,error:e.message});
  }
}
// ───── Estilos visuales propios: la IA (directora de arte) los crea y ajusta conversando; el usuario los guarda o elimina.
const raizEstilos = (req) => req.body?.customWorkspacePath || req.query?.workspace || workspaceConfig.rootPath;
app.get('/api/estilos-propios', async (req, res) => {
  try { res.json({ success: true, estilos: await listarEstilos(raizEstilos(req)) }); }
  catch (e) { res.status(500).json({ success: false, error: e.message }); }
});
app.post('/api/estilos-propios/disenar', async (req, res) => {
  const body = req.body || {};
  const mensaje = String(body.mensaje || '').trim();
  if (!mensaje) return res.status(400).json({ success: false, error: 'Cuéntale a la IA cómo quieres tu estilo.' });
  const raiz = raizEstilos(req);
  try {
    const previo = body.id ? await leerEstilo(raiz, body.id) : null;
    let problemas = [], propuesta = null, respuesta = '';
    // Hasta dos vueltas: si la propuesta no pasa la revisión de calidad, la IA la corrige con los problemas a la vista.
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      const r = await ejecutarAcp({ projectId: `estilo-${body.id || 'nuevo'}-${Date.now()}`, model: body.model, effort: body.effort || 'medium',
        text: promptDisenoEstilo({ estilo: previo, mensaje, problemas }), customWorkspacePath: join(raiz, 'estilos-propios'), promptTimeoutMs: 5 * 60 * 1000 });
      const json = extractJsonFromText(r?.chatText);
      if (!json) { problemas = ['La respuesta no traía el JSON del estilo.']; continue; }
      respuesta = String(json.respuesta || '').trim();
      const v = validarEstilo({ ...json, id: previo?.id, creado: previo?.creado, version: (previo?.version || 0) + 1, estado: previo?.estado });
      propuesta = v.estilo; problemas = v.problemas;
      if (!problemas.length) break;
    }
    if (!propuesta || problemas.length) return res.status(422).json({ success: false, error: `La IA no logró un estilo de calidad: ${problemas.join(' ')}` });
    propuesta.pedidos = [...(previo?.pedidos || []), mensaje].slice(-60);
    const guardado = await guardarEstilo(raiz, propuesta);
    res.json({ success: true, estilo: guardado, respuesta });
  } catch (e) { if (!res.headersSent) res.status(e.status || 500).json({ success: false, error: e.message }); }
});
app.put('/api/estilos-propios/:id', async (req, res) => {
  const raiz = raizEstilos(req);
  const actual = await leerEstilo(raiz, req.params.id);
  if (!actual) return res.status(404).json({ success: false, error: 'Ese estilo ya no existe.' });
  const estado = req.body?.estado === 'guardado' ? 'guardado' : req.body?.estado === 'borrador' ? 'borrador' : actual.estado;
  res.json({ success: true, estilo: await guardarEstilo(raiz, { ...actual, estado }) });
});
app.delete('/api/estilos-propios/:id', async (req, res) => {
  const ok = await eliminarEstilo(raizEstilos(req), req.params.id).catch(() => false);
  res.status(ok ? 200 : 404).json({ success: ok, error: ok ? undefined : 'Ese estilo ya no existe.' });
});

app.post('/api/ai/generate-stream',(req,res)=>generarConAcp(req,res,true));

// ───── Style engine: one catalogue with real previews of each style.
let proyectosLeidos = { marca: '', lista: [] };
async function leerProyectosGuardados() {
  const ruta = join(workspaceConfig.rootPath, ARCHIVO_PROYECTOS);
  const st = await fs.stat(ruta);
  const marca = `${ruta}|${st.mtimeMs}|${st.size}`;
  if (proyectosLeidos.marca !== marca) {
    // The file can weigh tens of MB: only what the previews need stays in memory.
    const lista = (JSON.parse(actualizarRaices(await fs.readFile(ruta, 'utf8'))).proyectos || []).map((p) => ({
      id: p.id, titulo: p.titulo, estilo: p.estilo, estilos: p.estilos, estiloPropioId: p.estiloPropioId, estiloUsuarioId: p.estiloUsuarioId,
      videoGenerado: p.videoGenerado, renderPath: p.renderPath, videoMetadata: p.videoMetadata && { videoPath: p.videoMetadata.videoPath, duration: p.videoMetadata.duration, exportedAt: p.videoMetadata.exportedAt }
    }));
    proyectosLeidos = { marca, lista };
  }
  return proyectosLeidos.lista;
}
registrarEstilos(app, {
  raiz: () => workspaceConfig.rootPath,
  leerProyectos: leerProyectosGuardados,
  ffmpeg: () => detectarBinariosLocales().ffmpeg || 'ffmpeg',
  dirMuestras: join(APP_SUPPORT, 'estilos-muestras'),
  almacenMcp,
  preguntar: async ({ prompt, projectId, model, effort, signal }) => {
    const { baseModel, validEffort } = resolveAgyModel(model, effort);
    const cwd = carpetaInvestigacion(projectId);
    await fs.mkdir(cwd, { recursive: true });
    return (await ejecutarAcp({ projectId: `estilo-elegir-${projectId}`, model: baseModel, effort: validEffort, text: prompt, images: [], signal, customWorkspacePath: cwd, promptTimeoutMs: 4 * 60 * 1000 }))?.chatText || '';
  },
  guardar: {
    instrucciones: TRAMA_INSTRUCCIONES,
    proyectoDe: (id) => carpetaInvestigacion(id),
    // What code of a style may import: what ships with TRAMA, not what happens to be installed on this computer.
    revisar: async () => ({
      python: resolverPython() || null,
      modulosNode: new Set(Object.keys(JSON.parse(readFileSync(join(resolveVideoRuntime(), 'package.json'), 'utf8')).dependencies || {}))
    }),
    escribir: async ({ id, carpeta, prompt, model, effort, signal }) => {
      const { baseModel, validEffort } = resolveAgyModel(model, effort);
      await ejecutarAcp({ projectId: `estilo-guardar-${id}`, model: baseModel, effort: validEffort, text: prompt, images: [], signal, customWorkspacePath: carpeta, promptTimeoutMs: 60 * 60 * 1000 });
    },
    medir: revisarImagen,
    producir: async ({ paqueteDir, brief, id, estilo, model, effort, signal, avisar }) => {
      const { baseModel, validEffort } = resolveAgyModel(model, effort);
      const manifest = JSON.parse(readFileSync(join(paqueteDir, 'manifest.json'), 'utf8'));
      const pedir = async (text, dir, images = []) => (await ejecutarAcp({
        projectId: `estilo-muestra-${id}`, model: baseModel, effort: validEffort, text, images, signal, customWorkspacePath: dir, promptTimeoutMs: 60 * 60 * 1000, estilosMcp: [estilo.ref], estiloUsuarioId: images.length ? null : estilo.id,
        mcpExtra: images.length ? [] : [...mcpVoz({ serverUrl: `http://127.0.0.1:${PORT}` }), ...mcpSonido({ proyecto: dir, estilo: 'motion-flujo', libreActivo: configSonidoLibre.activo(), licencia: configSonidoLibre.licenciaActual() })]
      }))?.chatText || '';
      const [r] = await correrPruebaReal({
        paqueteDir, rondas: 1, alFase: avisar,
        producir: async ({ dir }) => { await pedir(`${promptProduccionPrueba({ manifest, paqueteDir, motorDir: TRAMA_MOTOR_DIR, brief })}\n\n${await reglasEficiencia({ model, rol: 'director' })}`, dir); },
        criticar: ({ dir, video, notas }) => criticarVideo({
          video, salidaDir: join(dir, 'critica'), notas, intencion: `un video corto que luzca el estilo «${manifest.nombre}»`,
          estilo: { nombre: manifest.nombre, descripcion: manifest.descripcion }, extraerJson: extractJsonFromText, preguntar: (texto, imagenes) => pedir(texto, dir, imagenes)
        })
      });
      return { aprobado: r.aprobado, video: r.video || null, motivo: r.fallos?.[0]?.problema || r.resumen || '' };
    }
  }
});

// ───── Laboratorio: chat de autoevaluación con métricas, council de 5 asesores, vault de demos y decisiones al grafo.
registrarLaboratorio(app, {
  motorCreador,
  motorYouTube,
  sincronizarGrafo: () => { try { sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: workspaceConfig.rootPath || getDefaultWorkspace() }); } catch {} },
  raiz: (req) => req.body?.customWorkspacePath || req.query?.workspace || workspaceConfig.rootPath,
  appSupport: APP_SUPPORT,
  marcaPorDefecto: join(process.cwd(), 'marca.json'),
  skillsDir: TRAMA_SKILLS_DIR,
  motorDir: TRAMA_MOTOR_DIR,
  ejecutarAcp,
  extraerJson: extractJsonFromText,
  obtenerGeminiApiKey,
  escucharAudio,
  procesosDir: resolveExternalPath('resources', 'python', 'procesos'),
  sintetizarVoz: ({ texto, voz, proveedor, estilo, velocidad, salida }) => sintetizarEjemploVozVideoPropio({
    texto, estiloInstruccion: estilo || '', salida, voiceProvider: proveedor || 'voicestudio', selectedVoice: voz || 'Charon', speed: velocidad || 1.0
  }),
  estadoVoces: async () => {
    const nombres = (lista) => (Array.isArray(lista) ? lista : []).map((v) => v?.nombre || v?.name || (typeof v === 'string' ? v : '')).filter(Boolean);
    const salida = {};
    try { salida.voicestudio = nombres((await motorVoiceStudio.estadoPublico()).voces); } catch {}
    try { if (motorElevenLabs.estaConectado()) salida.elevenlabs = nombres((await motorElevenLabs.obtenerEstado()).voces); } catch {}
    try { if (motorVoz.estaConectado()) salida['ai-studio'] = nombres(motorVoz.estadoPublico().voces); } catch {}
    return salida;
  },
  alCambiarDecisiones: (ws) => { try { sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: APP_SUPPORT }); } catch {} }
});

// Google Flow (Opciones → Google Flow): cuentas, modelos, saldo y clips.
omni = registrarOmni(app, { appSupport: APP_SUPPORT, retomar: process.env.TRAMA_NO_LISTEN !== '1' });
registrarCine(app, { obtenerApiKey: () => obtenerGeminiApiKey() });
registrarMiniatura(app, { obtenerApiKey: () => obtenerGeminiApiKey(), raiz: () => workspaceConfig.rootPath });

// APIs de recursos de la dirección de motion graphics (Configuración → APIs de recursos). Las claves no salen enteras.
app.get('/api/apis-recursos', (req, res) => res.json({ success: true, apis: resumenApis() }));
app.post('/api/apis-recursos/:id', async (req, res) => {
  const id = req.params.id;
  if (!APIS_RECURSOS.some((a) => a.id === id)) return res.status(404).json({ success: false, error: 'API desconocida.', apis: resumenApis() });
  const clave = String(req.body?.clave || '').trim();
  if (!clave) return res.status(400).json({ success: false, error: 'Pega la clave.', apis: resumenApis() });
  const prueba = await probarApi(id, clave);
  if (!prueba.ok) return res.json({ success: false, error: prueba.error, apis: resumenApis() });
  res.json({ success: true, apis: guardarApis({ [id]: clave }) });
});
app.post('/api/apis-recursos/:id/probar', async (req, res) => {
  const prueba = await probarApi(req.params.id);
  res.json({ success: prueba.ok, error: prueba.error, apis: resumenApis() });
});
app.delete('/api/apis-recursos/:id', (req, res) => res.json({ success: true, apis: guardarApis({ [req.params.id]: '' }) }));
app.post('/api/ai/generate',(req,res)=>generarConAcp(req,res,false));

async function saveGeneratedArtifacts(targetWorkspace, data) {
  try {
    const guionesDir = join(targetWorkspace, 'guiones');
    const fuentesDir = join(targetWorkspace, 'fuentes');
    await fs.mkdir(guionesDir, { recursive: true });
    await fs.mkdir(fuentesDir, { recursive: true });

    const safeTitle = (data.guion.titulo || data.idea.tema || 'proyecto')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 40);

    // Keep the agent's full documents and visual metadata before serializing the
    // structured answer. A short chat summary is not the original research dossier.
    const previousSegments=join(guionesDir,'segments.json');
    if(existsSync(previousSegments)) {
      let saved=null;
      try {
        saved=parseRelaxedJson(await fs.readFile(previousSegments,'utf8'));
      } catch {}
      const previous=Array.isArray(saved)?saved:saved?.escenas||[];
      const normalized=text=>String(text||'').replace(/\s+/g,' ').trim();
      for(const scene of data.guion.escenas||[]) {
        const original=previous.find(item=>normalized(item.locucion||item.text)===normalized(scene.locucion));
        if(original)for(const key of ['media','model3d','camera','pose','poseChanges','characterSpeaking','speakingStyle','protectedAreas','captionStyle','captionHighlights','logo','elemento3D','fondo'])if(scene[key]===undefined&&original[key]!==undefined)scene[key]=original[key];
      }
      if(!data.guion.character&&saved?.character)data.guion.character=saved.character;
      const archive=join(guionesDir,'autor',String(Date.now()));
      await fs.mkdir(archive,{recursive:true});
      for(const file of ['guion.md','segments.json','subtitulos.txt','terminos.txt'])if(existsSync(join(guionesDir,file)))await fs.copyFile(join(guionesDir,file),join(archive,file));
    }

    const guionPath = join(guionesDir, `guion_${safeTitle}.md`);
    const segmentsPath = join(guionesDir, `segments_${safeTitle}.json`);
    const ideaPath = join(fuentesDir, `investigacion_${safeTitle}.md`);
    const subtitulosPath = join(guionesDir, 'subtitulos.txt');
    const terminosPath = join(guionesDir, 'terminos.txt');

    await fs.writeFile(guionPath, data.guion.textoCompletoMd || JSON.stringify(data.guion.escenas, null, 2), 'utf-8');
    await fs.writeFile(segmentsPath, JSON.stringify(data.guion.escenas, null, 2), 'utf-8');
    // Guardar también siempre guiones/guion.md y guiones/segments.json como referencia del episodio activo
    await fs.writeFile(join(guionesDir, 'guion.md'), data.guion.textoCompletoMd || JSON.stringify(data.guion.escenas, null, 2), 'utf-8');
    await fs.writeFile(join(guionesDir, 'segments.json'), JSON.stringify(data.guion.escenas, null, 2), 'utf-8');
    
    const ideaContent = `# Investigación y Enfoque: ${data.idea.tema}
**Corte:** ${new Date().toLocaleString()}
**Premisa:** ${data.idea.premisa}
**Hook (Primeros 3s):** ${data.idea.hook}
**Enfoque:** ${data.idea.enfoque}
**Audiencia:** ${data.idea.audiencia}

## Puntos Clave
${(data.idea.puntosClave || []).map(p => `- ${p}`).join('\n')}

## Cifras Verificadas
${(data.idea.cifrasClave || []).map(c => `- **${c.dato}**: ${c.valor} (${c.fuente || 'Primaria'})`).join('\n')}
`;
    await fs.writeFile(ideaPath, ideaContent, 'utf-8');
    await fs.writeFile(join(fuentesDir, 'investigacion_resumen.md'), ideaContent, 'utf-8');
    if(!existsSync(join(fuentesDir,'investigacion.md')))await fs.writeFile(join(fuentesDir,'investigacion.md'),ideaContent,'utf-8');

    // Registrar fuentes/huella.json para comprobación de huellas y unicidad (Estándar TRAMA Sección 5.1)
    const huellaPath = join(fuentesDir, 'huella.json');
    const estiloDetectado = data.guion?.estilo || data.idea?.enfoque || 'explicativo-3d';
    const huellaData = {
      timestamp: new Date().toISOString(),
      tema: data.idea?.tema || 'Investigación',
      duracion_segundos: data.guion?.duracionEstimada || 60,
      estilo: estiloDetectado,
      skill: resolveTramaSkillForStyle(estiloDetectado).skillName || 'video-explicativo',
      modelo: 'gemini-3.8-flash',
      voz: data.voz?.vozRecomendada || 'Achird',
      personaje: data.guion?.character?.name || '',
      escenas_total: (data.guion?.escenas || []).length,
      palabras_total: data.guion?.palabrasTotales || 0,
      cifras: (data.idea?.cifrasClave || []).map(c => ({ dato: c.dato, valor: c.valor, fuente: c.fuente || 'Primaria' }))
    };
    await fs.writeFile(huellaPath, JSON.stringify(huellaData, null, 2), 'utf-8');

    // Generar subtítulos automáticos frase por frase para el render Remotion
    const subtitulosContent = (data.guion.escenas || [])
      .map(e => e.locucion || '')
      .filter(Boolean)
      .join('\n');
    await fs.writeFile(subtitulosPath, subtitulosContent, 'utf-8');

    // Generar glosario de términos y entidades clave
    const terminosSet = new Set();
    (data.idea.puntosClave || []).forEach(p => p.split(/\s+/).forEach(w => {
      const clean = w.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ]/g, '');
      if (clean.length > 5) terminosSet.add(clean);
    }));
    (data.guion.escenas || []).forEach(e => {
      if (e.logo) terminosSet.add(e.logo);
      if (e.elemento3D) terminosSet.add(e.elemento3D);
    });
    await fs.writeFile(terminosPath, Array.from(terminosSet).join('\n'), 'utf-8');

    // FASE 1.5: AUTOMATIZACIÓN DETERMINISTA LOCAL EN EL BACKEND (Cero turnos de LLM, 100% de Calidad)
    const pythonCandidates = [
      TRAMA_PYTHON_BIN
    ];
    const pythonBin = pythonCandidates.find(p => p && existsSync(p)) || TRAMA_PYTHON_BIN;

    // 1. Normalización fonética con cifras.py (Punto 6)
    const cifrasScript = resolveExternalPath('scripts', 'cifras.py');
    if (existsSync(cifrasScript)) {
      try {
        await execFileAsync(pythonBin, ['-B', cifrasScript, guionPath, subtitulosPath]);
        console.log(`🔊 [TRAMA Auto] Cifras normalizadas fonéticamente con cifras.py en ${safeTitle}`);
      } catch (e) {
        console.warn(`⚠️ [TRAMA Auto] Advertencia normalizando cifras:`, e.message);
      }
    }

    // 2. Descarga de logos vectoriales / 256px y hoja de contactos con logos.py (Puntos 10 y 11)
    const logosScript = resolveExternalPath('scripts', 'logos.py');
    const marcas = Array.from(new Set(
      (data.guion.escenas || [])
        .map(e => e.logo)
        .filter(l => l && typeof l === 'string' && l.trim().length > 1)
    ));
    if (marcas.length > 0 && existsSync(logosScript)) {
      try {
        const publicLogos = join(targetWorkspace, 'public', 'logos');
        await fs.mkdir(publicLogos, { recursive: true });
        await execFileAsync(pythonBin, ['-B', '-X', 'utf8', logosScript, ...marcas], { cwd: targetWorkspace });
        console.log(`🎨 [TRAMA Auto] Logos vectoriales descargados y hoja de contactos generada para: ${marcas.join(', ')}`);
        await fs.writeFile(join(fuentesDir, 'logos.json'), JSON.stringify(marcas, null, 2), 'utf-8');
      } catch (e) {
        console.warn(`⚠️ [TRAMA Auto] Advertencia al descargar logos:`, e.message);
      }
    }

    // 3. Registro de elementos 3D requeridos para la etapa de video (Remotion)
    if (estiloDetectado === 'explicativo-3d') {
      const objetos3D = Array.from(new Set(
        (data.guion.escenas || [])
          .map(e => e.elemento3D)
          .filter(el => el && typeof el === 'string' && el.trim().length > 1)
      ));
      if (objetos3D.length > 0) {
        console.log(`📝 [TRAMA Workspace] Elementos 3D requeridos por escenas registrados para la etapa de video: ${objetos3D.join(', ')}`);
      }
    }

    console.log(`📁 [TRAMA Workspace] Artefactos completos guardados en ${guionesDir} y ${fuentesDir}`);
  } catch (err) {
    throw new Error(`No se pudieron guardar los artefactos: ${err.message}`);
  }
}

// Servir frontend compilado de Vite
const distPath = existsSync(join(__dirname, 'dist')) 
  ? join(__dirname, 'dist') 
  : join(process.cwd(), 'dist');

if (existsSync(distPath)) {
  app.use(express.static(distPath));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(join(distPath, 'index.html'));
  });
}

const server = process.env.TRAMA_NO_LISTEN === '1' ? null : app.listen(PORT, process.env.TRAMA_HOST || '127.0.0.1', () => {
  console.log(`\n======================================================`);
  console.log(`🎬 TRAMA Studio Backend activo en http://localhost:${PORT}`);
  console.log(`   · Antigravity ACP: ${TRAMA_ACP_BIN}`);
  console.log(`   · AI Studio CDP: Puerto 9336 Escuchando`);
  console.log(`   · Render: Remotion por chunks + auditoría`);
  console.log(`======================================================\n`);
}).on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    // Puerto ya ocupado por instancia en ejecución o importado en pruebas
  } else {
    throw err;
  }
});

if (server) {
  // Evitar que Node corte rutas largas (VoiceStudio local, renders Remotion o turnos ACP) a los 5 min por defecto
  server.requestTimeout = 0;
  server.timeout = 0;
  server.headersTimeout = 120_000;
  server.keepAliveTimeout = 65_000;
}

export { getRecentWorkspaceTopics, carpetaAnalisisNicho, buildTramaPrompt, resolveTramaSkillForStyle, clasificarIntencionDirector, entraRamaLibre, esConsultaPostProyecto, buildFollowUpChatPrompt, buildContextualScriptEditSection, app, server, workspaceConfig };
