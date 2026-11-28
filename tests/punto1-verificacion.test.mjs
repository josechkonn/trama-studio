import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';

const exec = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('PUNTO 1.1: Verificación de existencia de scripts de render y masterización', async () => {
  // 1. scripts/render.cjs y recursos
  const renderCjsPath = path.join(ROOT, 'scripts', 'render.cjs');
  const skillRenderCjsPath = path.join(ROOT, 'resources', 'skills', 'video-explicativo', 'scripts', 'render.cjs');
  assert.ok(fs.existsSync(renderCjsPath), 'scripts/render.cjs debe existir en el proyecto');
  assert.ok(fs.existsSync(skillRenderCjsPath), 'render.cjs de video-explicativo debe existir en resources');

  // 2. scripts/remotion.cjs y video-runtime
  const remotionCjsPath = path.join(ROOT, 'scripts', 'remotion.cjs');
  const videoRuntimeDir = path.join(ROOT, 'resources', 'video-runtime');
  assert.ok(fs.existsSync(remotionCjsPath), 'scripts/remotion.cjs debe existir');
  assert.ok(fs.existsSync(videoRuntimeDir), 'resources/video-runtime debe existir');
  assert.ok(fs.existsSync(path.join(videoRuntimeDir, 'package.json')), 'package.json de video-runtime debe existir');
  assert.ok(fs.existsSync(path.join(videoRuntimeDir, 'node_modules', 'remotion', 'package.json')), 'remotion debe estar instalado en video-runtime');

  // 3. scripts/hoja.mjs y scripts/masterizar.mjs
  const hojaPath = path.join(ROOT, 'scripts', 'hoja.mjs');
  const masterizarPath = path.join(ROOT, 'scripts', 'masterizar.mjs');
  assert.ok(fs.existsSync(hojaPath), 'scripts/hoja.mjs debe existir');
  assert.ok(fs.existsSync(masterizarPath), 'scripts/masterizar.mjs debe existir');

  // 4. Sintaxis correcta (node --check)
  const scriptsToCheck = [renderCjsPath, remotionCjsPath, hojaPath, masterizarPath];
  for (const script of scriptsToCheck) {
    const res = spawnSync('node', ['--check', script], { encoding: 'utf8' });
    assert.equal(res.status, 0, `Sintaxis inválida en ${script}: ${res.stderr}`);
  }
});

test('PUNTO 1.2: Ejecución real de masterizar.mjs con audio y calibración LUFS/dBTP', async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'focal-test-master-'));
  const inputWav = path.join(tmpDir, 'test_input.wav');
  const outputWav = path.join(tmpDir, 'test_output_mastered.wav');

  try {
    // Generar tono de prueba de 3 segundos
    await exec('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:a', 'pcm_s16le', inputWav]);
    assert.ok(fs.existsSync(inputWav), 'input.wav generado');

    // Ejecutar node scripts/masterizar.mjs con objetivo -14 LUFS y techo -1 dBTP
    const { stdout, stderr } = await exec('node', [
      path.join(ROOT, 'scripts', 'masterizar.mjs'),
      inputWav,
      outputWav,
      '--lufs', '-14',
      '--pico', '-1'
    ]);

    assert.ok(fs.existsSync(outputWav), 'output.wav masterizado generado');
    assert.match(stdout, /-14\.0 LUFS/, 'El output debe indicar que alcanzó -14.0 LUFS');

    // Medición independiente con ffprobe/ffmpeg ebur128
    const { ffmpeg, sonoridad } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'ffmpeg.mjs')).href);
    const medicion = sonoridad(outputWav);
    assert.ok(Math.abs(medicion.lufs - (-14.0)) <= 0.5, `LUFS medido (${medicion.lufs}) debe ser ~ -14.0`);
    assert.ok(medicion.pico <= -1.0 + 0.05, `True peak (${medicion.pico}) debe ser <= -1.0 dBTP`);
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});

test('PUNTO 1.3: Ejecución real de hoja.mjs generando hoja de contactos visual', async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'focal-test-hoja-'));
  const testVideo = path.join(tmpDir, 'sample_video.mp4');
  const testHoja = path.join(tmpDir, 'sample_hoja.png');

  try {
    // Generar video vertical 1080x1920 de 4 segundos
    await exec('ffmpeg', [
      '-y', '-f', 'lavfi', '-i', 'testsrc=duration=4:size=1080x1920:rate=30',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', testVideo
    ]);
    assert.ok(fs.existsSync(testVideo), 'video de prueba generado');

    // Ejecutar node scripts/hoja.mjs para extraer 8 cuadros
    const { stdout } = await exec('node', [
      path.join(ROOT, 'scripts', 'hoja.mjs'),
      testVideo,
      testHoja,
      '--n', '8'
    ]);

    assert.ok(fs.existsSync(testHoja), 'sample_hoja.png generado');
    assert.match(stdout, /8 cuadros en 6×2/, 'Salida indica 8 cuadros en grilla');

    const stat = await fsp.stat(testHoja);
    assert.ok(stat.size > 1000, 'El archivo PNG debe contener datos reales de imagen');
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});

test('PUNTO 1.4: buildTramaPrompt aplica fielmente GUION.md y MUNDO.md para explicativo-3d', async () => {
  const { buildTramaPrompt, resolveTramaSkillForStyle } = await import('../server.mjs');

  const skill = resolveTramaSkillForStyle('explicativo-3d');
  assert.equal(skill.skillName, 'video-explicativo');
  assert.ok(skill.exists, 'SKILL.md de video-explicativo debe existir en disco');

  const prompt = buildTramaPrompt({
    topic: 'Reactores nucleares para centros de datos de IA',
    style: 'explicativo-3d',
    format: 'horizontal',
    durationSeconds: 90,
    selectedVoice: 'Puck'
  });

  // 1. Skill asignada y ruta
  assert.match(prompt, /Usa la skill video-explicativo/);
  assert.match(prompt, /estándares de GUION\.md y MUNDO\.md de video-explicativo/);

  // 2. Mundo 3D físico continuo y tangible (cero torus-knot abstracto)
  assert.match(prompt, /Un solo mundo 3D tangible, NADA de fondos abstractos ni torus-knots genéricos/i);
  assert.match(prompt, /centro de datos con racks de servidores/i);
  assert.match(prompt, /planta industrial de energía con torres de enfriamiento/i);
  assert.match(prompt, /sala de control con pantallas táctiles/i);
  assert.match(prompt, /microchip con pistas superconductoras/i);

  // 3. Movimiento de cámara continuo cada 3-4s
  assert.match(prompt, /Cámara que se mueve de verdad/i);
  assert.match(prompt, /Recorre el mundo continuo sin cortes/i);
  assert.match(prompt, /Un plano cada 3 a 4 segundos/i);
  assert.match(prompt, /movimientos rápidos de barrido, planos cenitales o acercamientos macro/i);

  // 4. Gancho implacable de 0-3s sin saludos
  assert.match(prompt, /Gancho implacable \(Primeros 3 segundos\)/i);
  assert.match(prompt, /NADA de saludos vacíos \("hola a todos"\), ni rodeos \("en este video vamos a ver"\)/i);

  // 5. Cero relleno verbal
  assert.match(prompt, /No anuncies lo que vas a decir: dilo directo/i);
  assert.match(prompt, /NADA de etiquetas verbales \("El problema:\.\.\.", "Dato curioso:\.\.\.", "Ahora la parte buena:\.\.\."\)\. Son relleno\. Dilo directo\./i);

  // 6. Cifras reales y fonética
  assert.match(prompt, /Cifras reales de fuentes primarias/i);
  assert.match(prompt, /Cifras escritas en letras para locución/i);
  assert.match(prompt, /Remate final potente/i);

  // 7. Protagonista 3D que evoluciona
  assert.match(prompt, /Protagonista 3D que evoluciona/i);
});

test('PUNTO 1.5: esConsultaPostProyecto distingue consultas conversacionales (ej. TikTok) de modificaciones de guion', async () => {
  const { esConsultaPostProyecto, buildFollowUpChatPrompt } = await import('../server.mjs');

  // Si no hay guion previo, nunca es consulta post-proyecto (es el tema inicial)
  assert.equal(esConsultaPostProyecto('me podrias dar una descripcion para tiktok para este video? porfavor', false), false);

  // Con guion previo, pedir descripción de TikTok, Reels, hashtags o hacer preguntas es consulta conversacional
  assert.equal(esConsultaPostProyecto('me podrias dar una descripcion para tiktok para este video? porfavor', true), true);
  assert.equal(esConsultaPostProyecto('dame hashtags y un título para YouTube Shorts', true), true);
  assert.equal(esConsultaPostProyecto('¿qué opinas del gancho actual?', true), true);

  // Con guion previo, pedir cambios al guion o pulsar opciones de edición de guion NO es solo consulta
  assert.equal(esConsultaPostProyecto('Más ritmo: escenas más cortas', true), false);
  assert.equal(esConsultaPostProyecto('Cambiar la paleta', true), false);
  assert.equal(esConsultaPostProyecto('modifica el guion para agregar una escena más', true), false);

  const followUp = buildFollowUpChatPrompt({
    topic: 'me podrias dar una descripcion para tiktok para este video? porfavor',
    style: 'motion-flujo',
    format: 'vertical',
    projectContext: {
      titulo: 'El 25% de Google',
      ideaData: { premisa: 'El 25% del código de Google lo genera IA.', hook: 'Uno de cada cuatro renglones en Google...' },
      guionData: { escenas: [{ numero: 1, locucion: 'Uno de cada cuatro renglones en Google...' }] }
    },
    cwd: '/tmp/test'
  });
  // df3819e: the chat works as a full assistant, but production files stay protected unless the user asks to edit them.
  assert.match(followUp, /NO sobrescribas ni regeneres por tu cuenta los archivos de producción del video actual/);
  assert.match(followUp, /a menos que el usuario pida explícitamente editarlos/);
  assert.match(followUp, /El 25% de Google/);
});

test('PUNTO 1.6: clasificarIntencionDirector respeta la secuencia de etapas (idea -> guion -> voz -> video -> entrega)', async () => {
  const { clasificarIntencionDirector, buildContextualScriptEditSection } = await import('../server.mjs');

  // 1. Etapa 1 (Idea, sin guion): pedir cambiar el video o la voz sin haber creado un guion bloquea por secuencia
  const sinGuionVideo = clasificarIntencionDirector('cambia el video', { hasGuion: false, hasVoz: false, hasVideo: false, etapaActual: 'idea' });
  assert.equal(sinGuionVideo.intent, 'bloqueo_secuencia');
  assert.equal(sinGuionVideo.reason, 'sin_guion');

  // Etapa 1 (Idea): dar un tema válido crea el guion
  const crearIdea = clasificarIntencionDirector('El 25% del código de Google ya lo genera la IA', { hasGuion: false, hasVoz: false, hasVideo: false, etapaActual: 'idea' });
  assert.equal(crearIdea.intent, 'crear_guion');

  // 2. Etapa 2 (Guion creado, pero SIN Voz todavía): pedir cambiar el video, animaciones o exportar video bloquea por secuencia
  const estadoSoloGuion = { hasGuion: true, hasVoz: false, hasVideo: false, etapaActual: 'guion', selectedVoice: 'Fola' };
  const pedirCambiarVideoEnGuion = clasificarIntencionDirector('cambia el video porque no me gusta cómo se ve', estadoSoloGuion);
  assert.equal(pedirCambiarVideoEnGuion.intent, 'bloqueo_secuencia');
  assert.equal(pedirCambiarVideoEnGuion.reason, 'falta_voz_para_video');
  assert.match(pedirCambiarVideoEnGuion.message, /Etapa 2 \(Guion\)/);

  const pedirExportarEnGuion = clasificarIntencionDirector('exporta el video mp4', estadoSoloGuion);
  assert.equal(pedirExportarEnGuion.intent, 'bloqueo_secuencia');
  assert.equal(pedirExportarEnGuion.reason, 'falta_voz_para_video');

  // En Etapa 2 (Guion), pedir modificar el guion o generar la voz SÍ está permitido
  const editarGuionEnEtapa2 = clasificarIntencionDirector('cambia el gancho del guion en la escena 1', estadoSoloGuion);
  assert.equal(editarGuionEnEtapa2.intent, 'editar_guion');
  assert.equal(editarGuionEnEtapa2.allowed, true);

  const generarVozEnEtapa2 = clasificarIntencionDirector('cambia la voz a Sulafat más rápida', estadoSoloGuion);
  assert.equal(generarVozEnEtapa2.intent, 'generar_voz');
  assert.equal(generarVozEnEtapa2.voice, 'Sulafat');
  assert.equal(generarVozEnEtapa2.speed, 1.15);

  // 3. Etapa 3/4 (Guion + Voz listos): ahora SÍ se permite montar o modificar el video sin tocar el guion
  const estadoConVoz = { hasGuion: true, hasVoz: true, hasVideo: false, videoPreparado: true, etapaActual: 'video' };
  const editarVideoConVoz = clasificarIntencionDirector('cambia el video en la segunda parte para que tenga más movimiento', estadoConVoz);
  assert.equal(editarVideoConVoz.intent, 'editar_video');
  assert.equal(editarVideoConVoz.directorAction?.type, 'prepare_video');
  assert.equal(editarVideoConVoz.directorAction?.regenerate, true);

  // Pero si en Etapa 3 (sin video renderizado aún) pide ir a Entrega, bloquea por secuencia
  const irAEntregaSinVideo = clasificarIntencionDirector('ir a entrega', { hasGuion: true, hasVoz: true, hasVideo: false, etapaActual: 'voz' });
  assert.equal(irAEntregaSinVideo.intent, 'bloqueo_secuencia');
  assert.equal(irAEntregaSinVideo.reason, 'falta_video_para_entrega');

  // 4. Etapa 5 (Entrega, proyecto completado): cualquier pregunta, comentario o solicitud de copy es 'chat'
  const estadoEntrega = { hasGuion: true, hasVoz: true, hasVideo: true, videoPreparado: true, etapaActual: 'entrega' };
  assert.equal(clasificarIntencionDirector('me podrias dar una descripcion para tiktok para este video? porfavor', estadoEntrega).intent, 'chat');
  assert.equal(clasificarIntencionDirector('qué te pareció cómo quedó el cierre', estadoEntrega).intent, 'chat');

  // Y si en Entrega pide explícitamente rehacer desde cero vs editar una escena del guion:
  assert.equal(clasificarIntencionDirector('modifica la escena 2 del guion', estadoEntrega).intent, 'editar_guion');
  assert.equal(clasificarIntencionDirector('rehace el guion desde cero sobre otro tema', estadoEntrega).intent, 'rehacer_guion');

  // 5. buildContextualScriptEditSection incluye el guion actual para editar sin borrar de cero
  const editSection = buildContextualScriptEditSection({
    topic: 'cambia el gancho de la escena 1',
    projectContext: {
      titulo: 'El 25% de Google',
      ideaData: { premisa: 'IA en Google', hook: 'Hook original' },
      guionData: { escenas: [{ numero: 1, nombre: 'Apertura', locucion: 'Texto escena 1', direccionVisual: 'Visual 1' }] }
    }
  });
  assert.match(editSection, /MODO EDICIÓN DE GUION EXISTENTE/);
  assert.match(editSection, /Texto escena 1/);
});
