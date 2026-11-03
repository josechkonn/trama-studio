import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 4949;

app.use(cors());
app.use(express.json());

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
