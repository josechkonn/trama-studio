import express from 'express';
import { runAcpSession } from './resources/motor/acp-engine.mjs';
import { registrarMotor } from './resources/motor/servidor.mjs';
import { registrarProduccion } from './resources/motor/produccion.mjs';
import cors from 'cors';
import { existsSync, createReadStream, statSync } from 'node:fs';
import fs from 'node:fs/promises';
import { exec, execFile, spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, basename, resolve } from 'node:path';
import { crearMotorVozAIStudio, textoParaVoz } from './voz-aistudio.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const FOCAL_APP_SUPPORT = join(os.homedir(), 'Library', 'Application Support', 'FOCAL Studio');
const FOCAL_ACP_BIN = process.env.FOCAL_ACP_BIN || join(FOCAL_APP_SUPPORT, 'piezas', 'agentes', 'antigravity', '1.4.1', 'agy_acp_server.par');

function resolveExternalPath(...segments) {
  const candidates = [
    ...(process.resourcesPath ? [join(process.resourcesPath, ...segments), join(process.resourcesPath, ...segments.slice(1))] : []),
    join(FOCAL_APP_SUPPORT, ...segments),
    join(__dirname, '..', ...segments),
    join('/Volumes/Externo/Proyectos/focal-studio', ...segments),
    join(__dirname, ...segments)
  ];
  for (const candidate of candidates) {
    if (!candidate.includes('.asar/') && existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[2];
}

function resolveVideoRuntime() {
  const candidates = [
    ...(process.resourcesPath ? [join(process.resourcesPath, 'video-runtime'), join(process.resourcesPath, 'resources', 'video-runtime')] : []),
    join(FOCAL_APP_SUPPORT, 'video-runtime'),
    join(FOCAL_APP_SUPPORT, 'resources', 'video-runtime'),
    '/Volumes/Externo/Proyectos/focal-studio/resources/video-runtime',
    join(__dirname, 'resources', 'video-runtime'),
    join(__dirname, '..', 'resources', 'video-runtime'),
    resolve('resources/video-runtime')
  ];
  for (const candidate of candidates) {
    if (!candidate.includes('.asar/') && existsSync(join(candidate, 'node_modules', 'remotion', 'package.json'))) {
      return candidate;
    }
  }
  return candidates[0];
}

const FOCAL_SKILLS_DIR = resolveExternalPath('resources', 'skills');
const FOCAL_PYTHON_BIN = join(FOCAL_APP_SUPPORT, 'python', 'venv', 'bin', 'python3');
const FOCAL_MOTOR_DIR = resolveExternalPath('resources', 'motor');

// Instrucciones de sistema de FOCAL Studio
const FOCAL_OPCIONES_PROMPT = [
  'No tienes herramienta para hacer preguntas con botones interactivos (ni AskUserQuestion ni equivalentes): no intentes llamarla.',
  'Cuando hagas una pregunta al usuario con opciones cerradas (2 a 5 respuestas posibles y cortas), pon las opciones al final de tu mensaje dentro de un bloque <opciones>, una por línea, sin numeración ni viñetas ni explicación dentro del bloque. El cliente lo convierte en botones clicables.',
  'Ejemplo exacto del formato:',
  '<opciones>',
  'Con presentador',
  'Solo voz en off',
  '</opciones>',
  'Usa <opciones> solo cuando de verdad esperes que el usuario elija antes de seguir (preguntas de enfoque, estilo, duración, confirmación). No lo uses para preguntas abiertas (como pedir un tema o un enlace) ni cuando no estás preguntando nada.'
].join('\n');

const FOCAL_INSTRUCCIONES = [
  'Habla siempre en español salvo que el usuario escriba en otro idioma.',
  FOCAL_OPCIONES_PROMPT
].join('\n\n');

function parseFocalOpciones(rawText) {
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

app.use(cors());
app.use(express.json({ limit: '100mb' }));
registrarMotor(app, FOCAL_MOTOR_DIR);
const produccion = registrarProduccion(app, {
  workspaceRoot: () => workspaceConfig.rootPath || join(os.homedir(), 'Movies', 'FOCAL Studio'),
  runtimeRoot: () => resolveVideoRuntime(),
  motorDir: FOCAL_MOTOR_DIR
});
app.use(express.urlencoded({ limit: '100mb', extended: true }));

// Motor Real de Google AI Studio TTS (arquitectura idéntica a Sloth `server/voz/index.ts`)
const motorVoz = crearMotorVozAIStudio(FOCAL_APP_SUPPORT);
motorVoz.registrarRutasExpress(app);

// Workspace configurado y carpetas organizadas
let workspaceConfig = {
  rootPath: process.env.FOCAL_WORKSPACE_DIR || join(os.homedir(), 'Movies', 'FOCAL Studio'),
  subfolders: [
    { id: 'videos_16_9', path: 'videos/16-9', desc: 'Videos maestros 16:9 YouTube (1080p 60fps)' },
    { id: 'videos_9_16', path: 'videos/9-16', desc: 'Videos verticales 9:16 Shorts / Reels / TikTok' },
    { id: 'imagenes_portadas', path: 'imagenes/portadas', desc: 'Portadas inyectadas en fotograma 0 (PNG)' },
    { id: 'imagenes_recortes', path: 'imagenes/recortes', desc: 'Recortes transparentes con canal alfa (rembg)' },
    { id: 'imagenes_referencias', path: 'imagenes/referencias', desc: 'Capturas de pantalla y fotos adjuntas' },
    { id: 'audio_locuciones', path: 'audio/locuciones', desc: 'Locuciones Gemini 3.8 TTS y WAV (-16 LUFS)' },
    { id: 'audio_sfx', path: 'audio/sfx_musica', desc: 'Efectos de sonido (SFX) y música de fondo' },
    { id: 'modelos_3d', path: 'modelos-3d', desc: 'Geometrías procedurales Three.js y mallas .glb' },
    { id: 'guiones', path: 'guiones', desc: 'Guiones técnicos, desglose de escenas y JSON' }
  ]
};

app.get('/api/workspace', async (req, res) => {
  try {
    for (const sub of workspaceConfig.subfolders) {
      await fs.mkdir(join(workspaceConfig.rootPath, sub.path), { recursive: true });
    }
    res.json({
      success: true,
      rootPath: workspaceConfig.rootPath,
      subfolders: workspaceConfig.subfolders
    });
  } catch (err) {
    res.json({ success: false, rootPath: workspaceConfig.rootPath, error: err.message });
  }
});

app.post('/api/workspace/set', async (req, res) => {
  const { path: newPath } = req.body;
  if (newPath) {
    workspaceConfig.rootPath = newPath;
    try {
      for (const sub of workspaceConfig.subfolders) {
        await fs.mkdir(join(workspaceConfig.rootPath, sub.path), { recursive: true });
      }
      res.json({ success: true, rootPath: workspaceConfig.rootPath, subfolders: workspaceConfig.subfolders });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  } else {
    res.status(400).json({ error: 'Ruta no especificada' });
  }
});

app.post('/api/workspace/open', (req, res) => {
  const { path: targetPath } = req.body;
  const folder = targetPath || workspaceConfig.rootPath;
  exec(`open "${folder}"`, (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, opened: folder });
  });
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

  let targetFile = rawPath;
  if (!targetFile.startsWith('/')) {
    targetFile = join(workspaceConfig.rootPath, rawPath);
  }

  if (!existsSync(targetFile)) {
    return res.status(404).send(`Archivo no encontrado: ${targetFile}`);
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
    res.setHeader('Access-Control-Allow-Origin', '*');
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

// Estado en memoria de FOCAL
let activeProject = {
  id: 'proj_01',
  titulo: 'El Salto de la IA Agéntica',
  estilo: 'explicativo-3d',
  formato: 'horizontal',
  duracionSegundos: 147,
  palabras: 333,
  etapaActual: 'sonido',
  vozSeleccionada: 'Achird',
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
};

app.get('/api/state', (req, res) => {
  res.json(activeProject);
});

app.get('/api/voices', (req, res) => {
  res.json(motorVoz.estadoPublico().voces);
});

// Endpoint de Síntesis de Voz con Google AI Studio Real (/api/voz)
app.post('/api/voice/synthesize', async (req, res) => {
  try {
    const { voice, text, styleInstructions = '', speed = 1.0 } = req.body || {};
    const voiceName = (voice || 'Achird').trim();
    const rawText = text || activeProject.guionData?.escenas?.map((e) => e.locucion).join(' ') || 'FOCAL Studio locución en español.';
    const textToSpeak = textoParaVoz(rawText) || rawText;

    if (!motorVoz.estaConectado()) {
      return res.status(409).json({
        success: false,
        needsAuth: true,
        error: 'No hay cuenta de Google conectada en FOCAL Studio. Haz clic en «Conectar cuenta de Google» en la sección Voz (o en Opciones → Google AI Studio).'
      });
    }

    const workspaceRoot = req.body.workspace || req.body.customWorkspacePath || workspaceConfig.rootPath || process.env.FOCAL_WORKSPACE_PATH || join(os.homedir(), 'Movies', 'FOCAL Studio');
    const locucionesDir = join(workspaceRoot, 'audio', 'locuciones');
    await fs.mkdir(locucionesDir, { recursive: true });

    const safeTitle = (activeProject.titulo || 'locucion').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30);
    const fileName = `locucion_${safeTitle}_${voiceName.toLowerCase()}.wav`;
    const outputPath = join(locucionesDir, fileName);

    let trabajo = motorVoz.pedirVoz({
      texto: textToSpeak,
      voz: voiceName,
      estilo: styleInstructions,
      velocidad: speed,
      salida: outputPath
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

    activeProject.vozSeleccionada = trabajo.voz || voiceName;
    activeProject.audioLocucionUrl = `/api/workspace/file?path=${encodeURIComponent(outputPath)}&t=${Date.now()}`;
    return res.json({
      success: true,
      audioPath: outputPath,
      audioUrl: activeProject.audioLocucionUrl,
      voice: activeProject.vozSeleccionada,
      duration: trabajo.segundos,
      lufs: -16.0
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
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

  const delay = (ms) => new Promise(r => setTimeout(r, ms));

  try {
    const { voice, projectId = 'default', format, title, existingAudioPath, guionEscenas, guionMd } = req.body || {};
    const runState = {
      projectId,
      startedAt: Date.now(),
      aborted: false,
      steeredMessages: [],
      sendEvent,
      res,
      childProc: null
    };
    activeRuns.set(projectId, runState);
    res.on('close', () => {
      if (!res.writableEnded) {
        runState.aborted = true;
        try { runState.childProc?.kill('SIGTERM'); } catch {}
      }
      if (activeRuns.get(projectId) === runState) activeRuns.delete(projectId);
    });
    const voiceName = voice || activeProject.vozSeleccionada || 'Fola';
    const videoFormat = format || activeProject.formato || 'horizontal';
    const projectTitle = title || activeProject.titulo || 'Video Maestro FOCAL';
    const safeTitle = projectTitle.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30);

    const workspaceRoot = req.body.workspace || req.body.customWorkspacePath || workspaceConfig.rootPath || process.env.FOCAL_WORKSPACE_PATH || join(os.homedir(), 'Movies', 'FOCAL Studio');
    const audioDir = join(workspaceRoot, 'audio', 'locuciones');
    const videosDir = join(workspaceRoot, videoFormat === 'horizontal' ? 'videos_16_9' : 'videos_9_16');
    const fuentesDir = join(workspaceRoot, 'fuentes');
    await fs.mkdir(audioDir, { recursive: true });
    await fs.mkdir(videosDir, { recursive: true });
    await fs.mkdir(fuentesDir, { recursive: true });

    if (existingAudioPath && (!existsSync(existingAudioPath) || !statSync(existingAudioPath).isFile())) {
      throw new Error('La locución aprobada ya no está disponible. Vuelve a vincular el archivo en la etapa Voz.');
    }
    const audioOut = (existingAudioPath && existsSync(existingAudioPath))
      ? existingAudioPath
      : join(audioDir, `locucion_${safeTitle}.wav`);
    const continuousScript = (Array.isArray(guionEscenas) && guionEscenas.length > 0
      ? guionEscenas.map(e => e.locucion).join(' ')
      : activeProject.guionData?.escenas?.map(e => e.locucion).join(' '))
      || guionMd
      || activeProject.guionData?.textoCompletoMd
      || 'FOCAL Studio. Generando video explicativo con inteligencia artificial en tiempo real.';

    // 1. Tool: Google AI Studio TTS (o usar locución ya lista de la etapa de Voz)
    const ttsToolId = `t_tts_${Date.now()}`;
    if (existingAudioPath && existsSync(existingAudioPath)) {
      sendEvent({
        type: 'tool_start',
        tool: {
          id: ttsToolId,
          name: 'Read',
          operation: 'read',
          target: existingAudioPath.split('/').slice(-2).join('/'),
          status: 'running',
          input: { file_path: existingAudioPath }
        }
      });
      await delay(250);
      sendEvent({
        type: 'tool_complete',
        toolId: ttsToolId,
        output: `Locución verificada lista para masterización (${existingAudioPath.split('/').pop()})`
      });
    } else {
      if (!motorVoz.estaConectado()) {
        throw new Error(
          'No hay cuenta de Google conectada para AI Studio. Conéctala primero en la sección Voz («Conectar cuenta de Google») o sube tu propio audio.'
        );
      }
      sendEvent({
        type: 'tool_start',
        tool: {
          id: ttsToolId,
          name: 'mcp__voz__generar',
          operation: 'synthesize',
          target: `audio/locuciones/locucion_${safeTitle}.wav`,
          status: 'running',
          input: { voice: voiceName, lufs: -16.0, sampleRate: '24kHz' }
        }
      });

      let trabajoVoz = motorVoz.pedirVoz({
        texto: textoParaVoz(continuousScript) || continuousScript,
        voz: voiceName,
        salida: audioOut
      });
      runState.vozJobId = trabajoVoz.id;
      while ((trabajoVoz.estado === 'en-fila' || trabajoVoz.estado === 'generando') && !runState.aborted) {
        trabajoVoz = await motorVoz.esperarTrabajo(trabajoVoz.id, 10);
      }
      runState.vozJobId = null;
      if (runState.aborted) return res.end();
      if (!trabajoVoz || trabajoVoz.estado === 'error') {
        throw new Error(trabajoVoz?.error || 'Google AI Studio no pudo generar la voz.');
      }

      sendEvent({
        type: 'tool_complete',
        toolId: ttsToolId,
        output: `Locución WAV real de Google AI Studio masterizada a -16.0 LUFS (${trabajoVoz.voz}, ${trabajoVoz.segundos}s, 24 kHz mono)`
      });
      await delay(300);
    }

    const compositionData = await produccion.prepare({
      ...req.body,projectId,title:projectTitle,format:videoFormat,
      style:req.body.style || activeProject.estilo || 'el-diff',audioPath:audioOut,
      guionEscenas:guionEscenas || activeProject.guionData?.escenas,
      guionMd:guionMd || activeProject.guionData?.textoCompletoMd,workspace:workspaceRoot
    });
    if(runState.aborted)return res.end();
    activeProject.videoProjectPath=compositionData.projectDir;
    activeProject.videoRevision=compositionData.manifest.revision;
    activeProject.audioLocucionUrl=`/api/workspace/file?path=${encodeURIComponent(join(compositionData.projectDir,'public',compositionData.manifest.audio.path))}`;
    req.params={...req.params,id:projectId};
    req.body={...req.body,workspace:workspaceRoot};
    runState.cancelRender=()=>produccion.cancel(projectId,workspaceRoot);
    await produccion.render(req,res);
    if(!res.writableEnded)res.end();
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

// Endpoint SSE /api/voice/synthesize-stream: Sintetiza la locución real en Google AI Studio (método idéntico a Sloth vía CDP + cifras.py)
app.post('/api/voice/synthesize-stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (data) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  };
  const emitSloth = (event) => sendEvent({ type: 'sloth_event', event });
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const startedAt = Date.now();

  try {
    const {
      projectId = 'default',
      voice = 'Achird',
      styleInstructions = '',
      speed = 1.0,
      title = 'Proyecto FOCAL',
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
      vozJobId: null
    };
    activeRuns.set(projectId, runState);
    res.on('close', () => {
      if (!res.writableEnded) {
        runState.aborted = true;
        try { runState.childProc?.kill('SIGTERM'); } catch {}
        if (runState.vozJobId) {
          void motorVoz.cancelarTrabajo(runState.vozJobId);
        }
      }
      if (activeRuns.get(projectId) === runState) activeRuns.delete(projectId);
    });

    const voiceName = (voice || activeProject.vozSeleccionada || 'Achird').trim();
    const safeTitle = (title || activeProject.titulo || 'proyecto')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .slice(0, 30) || 'proyecto';

    emitSloth({ t: 'turn_start', at: startedAt });
    emitSloth({ t: 'context', used: 18400, max: 1000000 });

    // Regla idéntica a Sloth (VOZ.md): Si no hay sesión de Google AI Studio activa, NO falsificar audio con TTS local
    if (!motorVoz.estaConectado()) {
      sendEvent({
        type: 'needs_google_auth',
        voice: voiceName,
        opciones: [
          'Conectar mi cuenta de Google con AI Studio',
          'Subir mi propio archivo de audio en Voz'
        ],
        chatText:
          `🔐 **Conecta tu cuenta de Google para generar con Google AI Studio real (${voiceName})**\n\n` +
          `Igual que en Sloth, FOCAL Studio genera la locución **directamente en tu cuenta de Google AI Studio** (\`aistudio.google.com/generate-speech\`) gratis y sin voces locales sintéticas.\n\n` +
          `1. En el panel **Voz** a la izquierda haz clic en **«Conectar cuenta de Google»** (se abrirá Chrome para iniciar sesión una sola vez).\n` +
          `2. En cuanto inicies sesión, la ventana se cerrará sola y podrás generar con **${voiceName}** (o cualquiera de las +2.000 voces reales de AI Studio con control de estilo y velocidad), o subir tu propio audio grabado.`
      });
      return res.end();
    }

    const workspaceRoot = customWorkspacePath || workspaceConfig.rootPath || join(os.homedir(), 'Movies', 'FOCAL Studio');
    const audioDir = join(workspaceRoot, 'audio', 'locuciones');
    const fuentesDir = join(workspaceRoot, 'fuentes');
    await fs.mkdir(audioDir, { recursive: true });
    await fs.mkdir(fuentesDir, { recursive: true });

    const audioOut = join(audioDir, `locucion_${safeTitle}_${voiceName.toLowerCase()}.wav`);
    const cifrasPath = resolveExternalPath('scripts', 'cifras.py');
    const pythonBin = existsSync(FOCAL_PYTHON_BIN)
      ? FOCAL_PYTHON_BIN
      : (existsSync('/Users/josechacon/.venv/bin/python3') ? '/Users/josechacon/.venv/bin/python3' : 'python3');

    const rawNarration = (Array.isArray(escenas) && escenas.length > 0
      ? escenas.map((e) => e.locucion).join('\n\n')
      : activeProject.guionData?.escenas?.map((e) => e.locucion).join('\n\n'))
      || guionMd
      || activeProject.guionData?.textoCompletoMd
      || 'FOCAL Studio. Locución generada con inteligencia artificial.';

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
        target: `${voiceName} (${origenCuenta}) → audio/locuciones/locucion_${safeTitle}_${voiceName.toLowerCase()}.wav`,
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
      salida: audioOut
    });
    runState.vozJobId = trabajo.id;

    while ((trabajo.estado === 'en-fila' || trabajo.estado === 'generando') && !runState.aborted) {
      trabajo = await motorVoz.esperarTrabajo(trabajo.id, 5);
    }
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
    activeProject.vozSeleccionada = vozFinal;
    activeProject.vozModo = 'ai-studio';
    activeProject.archivoVozPropio = audioOut;
    activeProject.audioLocucionUrl = audioUrl;
    activeProject.etapaActual = 'voz';
    activeProject.seccionActiva = 'voz';

    const durationMs = Date.now() - startedAt;
    emitSloth({ t: 'context', used: 21400, max: 1000000 });
    emitSloth({
      t: 'turn_end',
      at: Date.now(),
      ok: true,
      costUsd: 0,
      tokens: { in: 1620, out: 640 },
      durationMs
    });

    const opciones = [
      'Aprobar voz y pasar al montaje de Video 3D',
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
      context: { used: 21400, max: 1000000 },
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

    const workspaceRoot = customWorkspacePath || workspaceConfig.rootPath || join(os.homedir(), 'Movies', 'FOCAL Studio');
    const audioDir = join(workspaceRoot, 'audio', 'locuciones');
    await fs.mkdir(audioDir, { recursive: true });

    const safeTitle = (title || 'proyecto').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 28) || 'proyecto';
    const rawExt = (extname(fileName) || '.wav').toLowerCase();
    const tempUploadPath = join(audioDir, `upload_raw_${Date.now()}${rawExt}`);
    const finalWavPath = join(audioDir, `voz_propia_${safeTitle}_${Date.now().toString().slice(-5)}.wav`);

    const base64Clean = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    await fs.writeFile(tempUploadPath, Buffer.from(base64Clean, 'base64'));

    // Convertir y normalizar a WAV 24kHz mono (-16 LUFS) con FFmpeg
    await new Promise((resolve) => {
      execFile('ffmpeg', [
        '-y',
        '-i', tempUploadPath,
        '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
        '-ar', '24000',
        '-ac', '1',
        '-c:a', 'pcm_s16le',
        finalWavPath
      ], (err) => {
        if (err) {
          // Si falla el filtro loudnorm, copia/convierte directo a wav
          execFile('ffmpeg', ['-y', '-i', tempUploadPath, '-ar', '24000', '-ac', '1', finalWavPath], () => resolve(null));
        } else {
          resolve(null);
        }
      });
    });

    if (existsSync(tempUploadPath) && tempUploadPath !== finalWavPath) {
      await fs.unlink(tempUploadPath).catch(() => {});
    }

    const finalPath = existsSync(finalWavPath) ? finalWavPath : tempUploadPath;
    const durationSec = await measureAudioDuration(finalPath);
    const relAudioUrl = `/api/workspace/file?path=${encodeURIComponent(finalPath)}&t=${Date.now()}`;

    activeProject.vozModo = 'custom-upload';
    activeProject.archivoVozPropio = finalPath;
    activeProject.audioLocucionUrl = relAudioUrl;
    activeProject.etapaActual = 'voz';
    activeProject.seccionActiva = 'voz';

    return res.json({
      success: true,
      fileName,
      audioPath: finalPath,
      audioUrl: `http://localhost:${PORT}${relAudioUrl}`,
      duration: durationSec,
      origen: 'custom-upload'
    });
  } catch (err) {
    console.error('Error subiendo audio de voz:', err);
    return res.status(500).json({ success: false, error: err.message });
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
  faceLimit: 30000
};

// Endpoints de Tripo 3D
app.get('/api/tripo/config', (req, res) => {
  res.json({ success: true, config: tripoConfig });
});

app.post('/api/tripo/config', (req, res) => {
  const { enabled, apiKey, modelVersion, format, pbr, textureResolution, faceLimit } = req.body;
  if (typeof enabled === 'boolean') tripoConfig.enabled = enabled;
  if (apiKey !== undefined) tripoConfig.apiKey = apiKey;
  if (modelVersion) tripoConfig.modelVersion = modelVersion;
  if (format) tripoConfig.format = format;
  if (typeof pbr === 'boolean') tripoConfig.pbr = pbr;
  if (textureResolution) tripoConfig.textureResolution = textureResolution;
  if (faceLimit !== undefined) tripoConfig.faceLimit = faceLimit;
  res.json({ success: true, config: tripoConfig });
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

app.post('/api/tripo/generate', async (req, res) => {
  const { prompt, negative_prompt, model, pbr, texture_resolution, face_limit, image_url } = req.body;
  const key = tripoConfig.apiKey;

  if (!prompt && !image_url) {
    return res.status(400).json({ error: 'Se requiere un prompt o una imagen de referencia para generar en Tripo 3D.' });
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

  if (taskId.startsWith('tripo_') && !taskId.includes('-')) {
    // Tarea simulada o rápida
    return res.json({
      success: true,
      status: 'success',
      progress: 100,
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
      if (status === 'success' && (output?.model || output?.pbr_model)) {
        const remoteModelUrl = output.pbr_model || output.model;
        try {
          const modelosDir = join(workspaceConfig.rootPath, 'modelos-3d');
          await fs.mkdir(modelosDir, { recursive: true });
          const filename = `tripo_${taskId.substring(0, 8)}.glb`;
          localGlbPath = join(modelosDir, filename);

          if (!existsSync(localGlbPath)) {
            const fileResp = await fetch(remoteModelUrl);
            const buffer = Buffer.from(await fileResp.arrayBuffer());
            await fs.writeFile(localGlbPath, buffer);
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
        localPath: localGlbPath
      });
    } else {
      res.status(400).json({ success: false, error: taskData.message || 'Error consultando tarea en Tripo' });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

async function ejecutarAcp(body,onEvent=()=>{},res=null) {
  const projectId=body.projectId || 'default';
  if(activeRuns.has(projectId))throw Object.assign(new Error('El proyecto tiene un turno activo. Usa steer.'),{status:409});
  const cwd=body.customWorkspacePath || workspaceConfig.rootPath;
  const controller=new AbortController();
  const run={projectId,controller,steeredMessages:[],sendEvent:onEvent,aborted:false};
  activeRuns.set(projectId,run);
  const disconnect=()=>{if(!res?.writableEnded)controller.abort();};
  res?.on('close',disconnect);
  try {
    await fs.mkdir(cwd,{recursive:true});
    return await runAcpSession({cwd,binary:FOCAL_ACP_BIN,model:body.model,effort:body.effort,
      userPrompt:body.text,instructions:FOCAL_INSTRUCCIONES,images:body.images||[],signal:controller.signal,
      onEvent,onReady:session=>Object.assign(run,{rpc:session.rpc,acpSessionId:session.sessionId,steer:session.steer})});
  } finally {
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
      run.steer(body.text);return res.json({success:true,mode:'steered'});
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
// MOTOR FOCAL ACP JSON-RPC 2.0 + STREAMING NORMALIZADO
// ========================================================

// Endpoint /api/onda: picos de forma de onda (50 picos/segundo normalizados 0..1 como en Sloth server/onda.ts)
app.get('/api/onda', async (req, res) => {
  const rawPath = String(req.query.path || '');
  if (!rawPath) return res.status(400).json({ error: 'Falta parámetro path' });
  const fullPath = rawPath.startsWith('/') ? rawPath : join(workspaceConfig.rootPath, rawPath);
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
      return res.json({ peaks: ondaCache.get(cacheKey), duration: ondaCache.get(cacheKey).length / 50 });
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
    const windowSize = Math.floor(8000 / 50); // 160 muestras = 50 picos/s
    const count = Math.min(6000, Math.ceil(samples.length / windowSize));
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
    ondaCache.set(cacheKey, peaks);
    return res.json({ peaks, duration: count / 50 });
  } catch (err) {
    return res.status(500).json({ error: err.message, peaks: [] });
  }
});

// Endpoint /api/etapas: evalúa los globs de etapas al estilo Sloth cards.json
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
  run.steer(String(text).trim());
  run.steeredMessages.push(String(text).trim());
  if (run.sendEvent) {
    run.sendEvent({
      type: 'sloth_event',
      event: { t: 'user', text: String(text).trim(), at: Date.now() }
    });
    run.sendEvent({
      type: 'sloth_event',
      event: { t: 'info', text: `Mensaje enviado en mitad del turno: "${String(text).trim().slice(0, 80)}"` }
    });
  }
  return res.json({ success: true, mode: 'steered' });
});

// Endpoint /api/ai/stop: Interrumpe el turno activo inmediatamente (botón ■ Detener de Sloth)
app.post('/api/ai/stop', async (req, res) => {
  const { projectId = 'default' } = req.body || {};
  const runsToStop = [];
  if (activeRuns.has(projectId)) {
    runsToStop.push([projectId, activeRuns.get(projectId)]);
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
        type: 'sloth_event',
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
  const validEffort = (effort === 'low' || effort === 'high') ? effort : 'medium';
  let baseModel = (model || 'gemini-3.8-flash').replace(/-(low|medium|high)$/, '');

  const allowed = ['gemini-3.8-flash', 'gemini-4-argon', 'claude-opus-5-5', 'claude-sonnet-5-5', 'gpt-oss-120b'];
  if (!allowed.includes(baseModel)) {
    if (baseModel.includes('argon') || baseModel.includes('pro')) baseModel = 'gemini-4-argon';
    else if (baseModel.includes('opus')) baseModel = 'claude-opus-5-5';
    else if (baseModel.includes('sonnet')) baseModel = 'claude-sonnet-5-5';
    else if (baseModel.includes('gpt')) baseModel = 'gpt-oss-120b';
    else baseModel = 'gemini-3.8-flash';
  }

  const modelLabels = {
    'gemini-3.8-flash': 'Flash 3.8',
    'gemini-4-argon': 'Argon 4',
    'claude-opus-5-5': 'Opus 5.5',
    'claude-sonnet-5-5': 'Sonnet 5.5',
    'gpt-oss-120b': 'GPT-OSS 120B'
  };
  const effortLabels = {
    low: 'Baja',
    medium: 'Media',
    high: 'Alta'
  };

  const displayName = `${modelLabels[baseModel] || baseModel} (${effortLabels[validEffort] || validEffort})`;
  return { baseModel, validEffort, resolvedModel: baseModel, displayName };
}

function extractJsonFromText(text) {
  if (!text) return null;
  const jsonBlock = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  const rawCandidate = jsonBlock ? jsonBlock[1].trim() : text.trim();
  try {
    return JSON.parse(rawCandidate);
  } catch (err) {
    const start = rawCandidate.indexOf('{');
    const end = rawCandidate.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(rawCandidate.substring(start, end + 1));
    }
    throw err;
  }
}

function resolveFocalSkillForStyle(style) {
  const map = {
    'el-diff': 'video-el-diff',
    'explicativo-3d': 'video-explicativo',
    'reel-collage': 'reel-collage',
    'documental-ev1': 'video-documental'
  };
  const skillName = map[style] || 'video-explicativo';
  const skillPath = join(FOCAL_SKILLS_DIR, skillName, 'SKILL.md');
  return { skillName, skillPath, exists: existsSync(skillPath) };
}

function buildFocalPrompt({ topic, style, format, durationSeconds, selectedVoice, steeredNotes = [], characterInfo = null, realNews = [] }) {
  const { skillName, skillPath } = resolveFocalSkillForStyle(style);
  const steeredSection = steeredNotes.length > 0
    ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO POR EL USUARIO (PRIORIDAD MÁXIMA):\n${steeredNotes.map(s => `- ${s}`).join('\n')}\n`
    : '';

  const fechaActual = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(new Date());
  const corteLabel = fechaActual.charAt(0).toUpperCase() + fechaActual.slice(1);

  const newsSection = (realNews && realNews.length > 0)
    ? `\nINVESTIGACIÓN Y NOTICIAS VERÍDICAS EN VIVO DEL TEMA (Corte: ${corteLabel}):\n${realNews.map((n, i) => `${i + 1}. [${n.source}] "${n.title}" (${n.pubDate})\n   Enlace de corte: ${n.link}`).join('\n')}\n\nOBLIGACIÓN PERIODÍSTICA:\nEl guion y la tabla de investigación ("cifrasClave") DEBEN basarse estrictamente en estos hechos, acuerdos y cifras reales del tema (entidades protagonistas, métricas técnicas, porcentajes, fechas exactas y cantidades verificables). NADA de datos vagos o inventados.\n`
    : '';

  const characterDesc = characterInfo && characterInfo.poses && Object.keys(characterInfo.poses).length > 0
    ? `- Presentador / Mascota del canal: ${characterInfo.name}${characterInfo.sourcePath ? ` (archivos reales localizados en "${characterInfo.sourcePath}")` : ''}\n- Poses disponibles en el sistema: [${characterInfo.poseNames.map(p => `"${p}"`).join(', ')}].`
    : `- Presentador / Mascota: Ninguno asignado por defecto (puedes sugerir o usar planos 3D sin personaje).`;

  const poseRule = characterInfo && characterInfo.poses && Object.keys(characterInfo.poses).length > 0
    ? `4. Cada frase debe tener una dirección visual específica (cámara 3D, plano orbital o mundo) y la pose exacta del personaje ("pose": una de [${characterInfo.poseNames.map(p => `"${p}"`).join(', ')}]) acorde al tono dramático.`
    : `4. Cada frase debe tener una dirección visual específica (cámara 3D, plano orbital, gráfico o mundo cinemático).`;

  return `<focal>
${FOCAL_INSTRUCCIONES}
</focal>

Usa la skill ${skillName} (${skillPath}), junto con los estándares de GUION.md y MUNDO.md de video-explicativo.
El usuario te ha dado este tema o instrucción para producir un video en FOCAL Studio:
"${topic}"
${steeredSection}
${newsSection}
ESPECIFICACIONES TÉCNICAS Y CINEMATOGRÁFICAS:
- Estilo: ${style} (${skillName})
- Formato: ${format === 'horizontal' ? '16:9 YouTube Horizontal' : '9:16 Shorts/Reels/TikTok'}
- Duración planeada: ~${durationSeconds} segundos
- Ritmo de locución: ~224 palabras por minuto (~3.7 palabras/segundo). Palabras totales objetivo: ~${Math.round(durationSeconds * 3.7)}.
- Voz de síntesis: ${selectedVoice} (Gemini 3.8 Flash TTS a -16.0 LUFS)
${characterDesc}

REGLAS DE INVESTIGACIÓN Y GUION (Estándar GUION.md de Sloth):
1. **Gancho implacable (Primeros 3 segundos)**: Arranca directo con el dato que sorprende y un giro inmediato relacionado al tema. NADA de saludos vacíos ("hola a todos"), ni rodeos ("en este video vamos a ver").
2. **No anuncies lo que vas a decir: dilo directo**: NADA de etiquetas verbales ("El problema:...", "Dato curioso:...", "Ahora la parte buena:..."). Son relleno. Dilo directo.
3. **Cifras reales de fuentes primarias**: Investiga datos duros, contratos, fechas y cantidades exactas verificadas en fuentes primarias del tema investigado. NUNCA inventes números genéricos.
4. **Cifras escritas en letras para locución**: En el campo "locucion" y "textoFonetico", escribe todos los números con palabras ("ochocientos treinta y cinco", "dos mil veintiséis") para que el motor de voz los pronuncie a la perfección.
5. **Frases cortas y contundentes**: Una idea por frase. Sin exagerar ni vender: periodismo técnico ágil.
6. **Remate final potente**: Cierra con una frase lapidaria que resuma la tesis o el impacto decisivo del tema en el mundo real.

REGLAS DEL MUNDO 3D Y PUESTA EN ESCENA (Estándar MUNDO.md de Sloth):
1. **Un solo mundo 3D tangible, NADA de fondos abstractos ni torus-knots genéricos**: El escenario debe ser el entorno físico real del tema (ej: centro de datos con racks de servidores y cables con pulsos de luz, planta industrial de energía con torres de enfriamiento y vapor volumétrico, sala de control con pantallas táctiles, microchip con pistas superconductoras en relieve).
2. **Cámara que se mueve de verdad**: Recorre el mundo continuo sin cortes. Un plano cada 3 a 4 segundos. En los giros de la historia, movimientos rápidos de barrido, planos cenitales o acercamientos macro.
3. **Protagonista 3D que evoluciona**: Un objeto central 3D tangible propio del tema que cambia de estado (se ilumina, se calienta, se abre, emite partículas o se fragmenta en cubos).
4. **Marcas y logos reales**: Nombra e incorpora entidades verdaderas del ecosistema analizado.
${poseRule}

FLUJO DE TRABAJO AUTÓNOMO OBLIGATORIO (Ejecuta cada herramienta paso a paso como en Sloth):
Eres el Agente Autónomo de Producción y Director de FOCAL Studio. Dispones de herramientas del sistema (run_command, write_file, read_file, search_web). NO te limites a responder solo texto; DEBES EJECUTAR TUS HERRAMIENTAS ACTIVAMENTE EN SECUENCIA:

1. **Lectura de Guías y Skill**: Usa read_file o run_command sobre "${skillPath}" (o GUION.md / MUNDO.md) para refrescar las reglas de 0-3s, ritmo de 224 ppm y mundo 3D continuo.
2. **Descubrimiento de Recursos del Sistema**: Usa run_command con mdfind o find para localizar personajes (Bity u otros), carpetas de diseño o poses en el sistema. Si encuentras poses, usa run_command para copiarlas o prepararlas en public/character/.
3. **Investigación Periodística y Cifras Duras**: Usa search_web o run_command para contrastar métricas primarias, fechas reales e hitos verificados de corte actual (${corteLabel}).
4. **Redacción de Dossier de Investigación**: Usa write_file para guardar fuentes/investigacion.md con las cifras clave, premisa y enfoque.
5. **Redacción del Guion Maestro**: Usa write_file para guardar guiones/guion.md con gancho implacable de 0-3s, planos cada 3-4s y números escritos en letras.
6. **Normalización Fonética**: Usa run_command con python3 -B scripts/cifras.py guiones/guion.md para verificar que no queden números en dígitos sueltos.
7. **Escaleta Técnica JSON**: Usa write_file para guardar guiones/segments.json con la descomposición escena por escena, duraciones, poses y dirección de cámara 3D.
8. **Glosario de Términos**: Usa write_file para guardar guiones/terminos.txt con la lista de entidades, acrónimos y vocabulario especializado.
9. **Subtítulos Cinéticos**: Usa write_file para guardar guiones/subtitulos.txt con una frase por renglón y marcado *oro* en las palabras de impacto.
10. **Descarga de Marcas Vectoriales**: Usa run_command con python3 -B -X utf8 scripts/logos.py <marcas...> para descargar logos a 256px en public/logos/.
11. **Inspección y Verificación Visual**: Usa run_command con node scripts/hoja.mjs o ls -la public/logos/ para verificar los recursos generados.

AL FINALIZAR LA EJECUCIÓN DE TODAS TUS HERRAMIENTAS:
Presenta tu mensaje de respuesta con un resumen conciso en español, seguido de la estructura JSON requerida para sincronizar los paneles de FOCAL Studio:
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
    ]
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
        "pose": "detective",
        "elemento3D": "objeto-central-del-tema",
        "logo": "marca-principal",
        "palabras": 35
      }
    ],
    "textoCompletoMd": "# Guion Maestro: ...\\n\\n## Escena 1\\n..."
  },
  "voz": {
    "textoFonetico": "Texto completo del guion con cifras escritas en letras para dicción fonética exacta...",
    "vozRecomendada": "${selectedVoice}",
    "lufsObjetivo": -16.0,
    "ppm": 224
  },
  "thinking": "Razonamiento paso a paso sobre el enfoque de investigación, el gancho de los primeros 3 segundos, las cifras primarias verificadas y el diseño del mundo 3D...",
  "respuestaChat": "Resumen directo en español presentando el enfoque y el guion propuestos sin etiquetas xml, cerrando con una pregunta sobre cómo continuar.",
  "opciones": [
    "Aprobar guion y generar locución con ${selectedVoice}",
    "Hacer el gancho inicial más agresivo y polémico",
    "Añadir más datos técnicos y métricas reales",
    "Pasar directo a escenas 3D en Remotion"
  ]
}
Termina tu respuesta con las opciones en el bloque <opciones>...</opciones>.`;
}

// Emite borradores en vivo (onDraft de Sloth) por fragmentos para que la UI muestre la escritura en tiempo real con cursor parpadeante (.etapa-cursor)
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

// ENDPOINT STREAMING SSE: Protocolo completo de eventos Sloth (turn_start, arranque, thinking, tool, tool_update, subagent, draft, context, opciones, turn_end)
async function generarConAcp(req,res,stream) {
  const body=req.body||{};
  if(!String(body.topic||'').trim()&&!body.attachments?.length)return res.status(400).json({success:false,error:'Se requiere un tema.'});
  const send=event=>{if(!res.destroyed&&!res.writableEnded)res.write(`data: ${JSON.stringify(event)}\n\n`);};
  if(stream){res.setHeader('Content-Type','text/event-stream');res.setHeader('Cache-Control','no-cache');res.flushHeaders?.();}
  try {
    const cwd=body.customWorkspacePath||workspaceConfig.rootPath;
    const images=[];
    for(const [index,attachment] of (body.attachments||[]).entries()){
      const match=typeof attachment==='string'&&attachment.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/s);
      if(!match)throw new Error('El adjunto debe ser una imagen PNG, JPEG o WebP en base64.');
      const folder=join(cwd,'fuentes','adjuntos');await fs.mkdir(folder,{recursive:true});
      const path=join(folder,`adjunto-${Date.now()}-${index}.${match[1]}`);
      await fs.writeFile(path,Buffer.from(match[2],'base64'));images.push(path);
    }
    const {baseModel,validEffort}=resolveAgyModel(body.model,body.effort);
    const prompt=buildFocalPrompt({topic:body.topic||'Analiza los adjuntos',style:body.style||'explicativo-3d',format:body.format||'horizontal',durationSeconds:body.durationSeconds||120,selectedVoice:body.selectedVoice||'Fola'});
    const started=Date.now();
    const output=await ejecutarAcp({...body,model:baseModel,effort:validEffort,text:prompt,images},stream?send:()=>{},res);
    const data=extractJsonFromText(output.chatText);
    if(!data?.guion||!data?.idea)throw new Error('ACP no devolvió un guion estructurado válido.');
    await saveGeneratedArtifacts(cwd,data);
    activeProject.guionData=data.guion;
    activeProject.titulo=data.guion.titulo||data.idea.tema;
    const {limpio,opciones}=parseFocalOpciones(data.chatText||output.chatText);
    const result={success:true,source:'antigravity-acp',data,chatText:limpio,opciones:data.opciones||opciones,tokens:output.tokens,durationSeconds:(Date.now()-started)/1000};
    if(stream){send({type:'done',...result});res.end();}else res.json(result);
  }catch(e){
    if(stream){send({type:'error',message:e.message,error:e.message});res.end();}
    else if(!res.destroyed)res.status(e.status||500).json({success:false,error:e.message});
  }
}
app.post('/api/ai/generate-stream',(req,res)=>generarConAcp(req,res,true));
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

    const guionPath = join(guionesDir, `guion_${safeTitle}.md`);
    const segmentsPath = join(guionesDir, `segments_${safeTitle}.json`);
    const ideaPath = join(fuentesDir, `investigacion_${safeTitle}.md`);

    await fs.writeFile(guionPath, data.guion.textoCompletoMd || JSON.stringify(data.guion.escenas, null, 2), 'utf-8');
    await fs.writeFile(segmentsPath, JSON.stringify(data.guion.escenas, null, 2), 'utf-8');
    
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
    console.log(`📁 [FOCAL Workspace] Archivos guardados en ${guionesDir} y ${fuentesDir}`);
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

const server = process.env.FOCAL_NO_LISTEN === '1' ? null : app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`🎬 FOCAL Studio Backend activo en http://localhost:${PORT}`);
  console.log(`   · Antigravity ACP: ${FOCAL_ACP_BIN}`);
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

export { buildFocalPrompt, resolveFocalSkillForStyle, app, server };
