import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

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
    const { ffmpeg, sonoridad } = await import(path.join(ROOT, 'scripts', 'ffmpeg.mjs'));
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

test('PUNTO 1.4: buildFocalPrompt aplica fielmente GUION.md y MUNDO.md para explicativo-3d', async () => {
  const { buildFocalPrompt, resolveFocalSkillForStyle } = await import('../server.mjs');

  const skill = resolveFocalSkillForStyle('explicativo-3d');
  assert.equal(skill.skillName, 'video-explicativo');
  assert.ok(skill.exists, 'SKILL.md de video-explicativo debe existir en disco');

  const prompt = buildFocalPrompt({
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
