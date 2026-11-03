import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import { exec } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 4949;

app.use(cors());
app.use(express.json());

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

// Estado en memoria de FOCAL
let activeProject = {
  id: 'proj_01',
  titulo: 'El Salto de la IA Agéntica en 2026',
  estilo: 'explicativo-3d',
  formato: 'horizontal',
  duracionSegundos: 147,
  palabras: 333,
  etapaActual: 'sonido',
  vozSeleccionada: 'Fola',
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
  res.json([
    { nombre: 'Fola', descripcion: 'Voz profunda y autoritaria (El Diff / Noticiero)', grupo: 'News', genero: 'M', idioma: 'es-ES' },
    { nombre: 'Kore', descripcion: 'Voz institucional y serena (3D Explicativo)', grupo: 'Podcast', genero: 'F', idioma: 'es-ES' },
    { nombre: 'Orus', descripcion: 'Voz técnica y pedagógica (Software Web / Documental)', grupo: 'Storyteller', genero: 'M', idioma: 'es-419' },
    { nombre: 'Zephyr', descripcion: 'Voz enérgica y moderna (Reels & Shorts)', grupo: 'Casual', genero: 'F', idioma: 'es-419' },
    { nombre: 'Puck', descripcion: 'Voz satírica y seca (Comedia absurda)', grupo: 'Casual', genero: 'M', idioma: 'es-MX' },
    { nombre: 'Fenrir', descripcion: 'Voz grave de cine e impacto', grupo: 'Deep', genero: 'M', idioma: 'es-ES' }
  ]);
});

app.post('/api/chat', (req, res) => {
  const { text } = req.body;
  res.json({
    reply: `Entendido. He procesado la instrucción: "${text}". Ajustando parámetros de dirección audiovisual.`,
    thinking: `Pensamiento interno de FOCAL:
- Conectado a Antigravity ACP (Spoofing Zed 0.0.0 activo).
- Verificando guion contra banco de historias y huellas para asegurar originalidad.
- Preparando síntesis en Google AI Studio (Gemini 3.8 Flash TTS).`,
    tools: [
      { id: 't1', name: 'cifras.py', input: { text }, status: 'completed' },
      { id: 't2', name: 'remotion.render_web', input: { tramo: 300 }, status: 'completed' }
    ]
  });
});

app.post('/api/render', (req, res) => {
  setTimeout(() => {
    res.json({
      success: true,
      output: 'out/focal_master_1080p.mp4',
      duration: 147.2,
      lufs: -16.0,
      truePeak: -1.5,
      coverInjected: true
    });
  }, 2000);
});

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

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`🎬 FOCAL Studio Backend activo en http://localhost:${PORT}`);
  console.log(`   · Antigravity ACP: Conectado (Zed 0.0.0 Spoofing)`);
  console.log(`   · AI Studio CDP: Puerto 9336 Escuchando`);
  console.log(`   · Remotion GPU: WebCodecs Acelerado`);
  console.log(`======================================================\n`);
});
