import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  CATALOGO_HERRAMIENTAS,
  PERFILES_HERRAMIENTAS,
  TODAS_HERRAMIENTAS,
  validarHerramientasEstilo,
  derivarConfigDesdeHerramientas,
  resumenHerramientasParaDirector,
  resumenHerramientasParaIA
} from '../resources/motor/herramientas-estilo.mjs';
import {
  guardarEstiloUsuario,
  leerEstiloUsuario,
  verificarEstiloNativo
} from '../resources/motor/estilos-paquete.mjs';
import { seccionEstiloUsuario } from '../resources/motor/estilo-usuario-runtime.mjs';
import { promptArquitectoEstilos } from '../resources/motor/laboratorio/taller-estilos.mjs';
import { crearManejadorComposicionMcp, HERRAMIENTAS_MCP } from '../resources/motor/composicion-mcp.mjs';

const MCP_SCRIPT = fileURLToPath(new URL('../resources/motor/composicion-mcp.mjs', import.meta.url));

test('herramientas-estilo: perfiles, validación, derivación y directivas para director', () => {
  assert.ok(TODAS_HERRAMIENTAS.length >= CATALOGO_HERRAMIENTAS.visual.length);

  const px = validarHerramientasEstilo({ perfil: 'pixel-art-2d' });
  assert.equal(px.valido, true);
  assert.deepEqual(px.herramientas.activas, PERFILES_HERRAMIENTAS['pixel-art-2d']);

  const derPx = derivarConfigDesdeHerramientas(px.herramientas);
  assert.equal(derPx.motorBaseSugerido, 'compositor');
  assert.equal(derPx.interfazSugerida.controles.tripo3d, false);
  assert.equal(derPx.interfazSugerida.voz.requerida, 'no');
  assert.ok(derPx.desactivadas.includes('3d'));
  assert.ok(derPx.desactivadas.includes('motion-graphics'));

  const cine = validarHerramientasEstilo({ perfil: 'cinematografico' });
  const derCine = derivarConfigDesdeHerramientas(cine.herramientas);
  assert.equal(derCine.motorBaseSugerido, 'compositor');
  assert.equal(derCine.interfazSugerida.controles.tripo3d, true);
  assert.equal(derCine.interfazSugerida.entradas.grabacionesVideo, 'opcional');
  assert.equal(derCine.interfazSugerida.voz.requerida, 'obligatoria');

  const bad = validarHerramientasEstilo({ activas: ['no-existe'] });
  assert.equal(bad.valido, false);

  const dup = validarHerramientasEstilo({ activas: ['2d', '2d'] });
  assert.equal(dup.valido, false);

  const dirTxt = resumenHerramientasParaDirector(px.herramientas);
  assert.ok(dirTxt.includes('HERRAMIENTAS ACTIVAS: 2d, pixel-art'));
  assert.ok(dirTxt.includes('HERRAMIENTAS DESACTIVADAS (NO USAR):'));
  assert.ok(resumenHerramientasParaIA().includes('herramientas.json'));
});

test('paquete de estilo con herramientas.json: guarda, lee, verifica e inyecta en director y taller', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-herr-'));
  try {
    const manifest = {
      schemaVersion: 1,
      id: 'pixel-retro-test',
      nombre: 'Pixel Retro Test',
      descripcion: 'Estilo 2D pixel art sin 3D ni voz.',
      motorBase: 'compositor',
      etapas: [{ nombre: 'Video', listo: 'out/video.mp4', fase: 'video' }]
    };
    const skillMd = '---\nname: pixel-retro-test\ndescription: Pixel art\n---\n\n## Formato\nVertical 9:16 y horizontal 16:9.\n';
    const herrJson = JSON.stringify({
      version: 1,
      perfil: 'pixel-art-2d',
      notas: { 'shaders-glsl': 'CRT suave' }
    });

    const saved = await guardarEstiloUsuario(ws, {
      manifest,
      skillMd,
      archivosExtra: [{ ruta: 'herramientas.json', datos: herrJson }]
    });
    assert.equal(saved.verificacion.valido, true, saved.verificacion.errores.join('; '));

    const leido = await leerEstiloUsuario(ws, 'pixel-retro-test');
    assert.ok(leido.herramientas.activas.includes('pixel-art'));
    assert.equal(leido.herramientas.notas['shaders-glsl'], 'CRT suave');

    const secDir = await seccionEstiloUsuario({ workspace: ws, id: 'pixel-retro-test', motorDir: '/tmp', skillsDir: '/tmp', enfoque: 'director' });
    assert.ok(secDir.includes('HERRAMIENTAS ACTIVAS:'));
    assert.ok(secDir.includes('HERRAMIENTAS DESACTIVADAS (NO USAR):'));

    const verBad = verificarEstiloNativo({
      manifest,
      skillMd,
      archivos: ['manifest.json', 'SKILL.md', 'herramientas.json'],
      herramientas: { activas: ['herramienta-falsa'] }
    });
    assert.equal(verBad.valido, false);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }

  const prompt = promptArquitectoEstilos({ sesion: { borrador: { manifest: { motorBase: 'compositor' } } }, mensaje: 'crea estilo pixel art' });
  assert.ok(prompt.includes('herramientas.json'));
});

test('composicion-mcp: herramientas atómicas, archivos .frag, keyframes y rechazo de escape de ruta', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-mcp-'));
  try {
    const mcp = crearManejadorComposicionMcp({ proyectoDir: dir });
    assert.equal(mcp.tools.length, HERRAMIENTAS_MCP.length);

    await mcp.call('aplicar_preset_look', { preset: 'cyber-neon' });
    await mcp.call('configurar_camara', { camara: { fov: 45, zoom: 1.15, shake: 0.25 } });
    await mcp.call('agregar_capa', {
      capa: { id: 'overlay-1', tipo: 'solido', inicio: 0, duracion: 5, blendMode: 'screen', transform: { opacidad: 0.2 } }
    });
    await mcp.call('definir_keyframe', { objetivo: 'capa:overlay-1.transform.opacidad', t: 0, v: 0, easing: 'ease-in' });
    await mcp.call('definir_keyframe', { objetivo: 'capa:overlay-1.transform.opacidad', t: 2, v: 0.8 });
    await mcp.call('definir_keyframe', { objetivo: 'camara.zoom', t: 0, v: 1.0, easing: 'ease-out' });
    await mcp.call('definir_keyframe', { objetivo: 'camara.zoom', t: 3, v: 1.3 });
    await mcp.call('agregar_shader', {
      shader: { id: 'scan-1', tipo: 'custom', archivo: 'shaders/scan.frag', codigo: 'void main(){ gl_FragColor = vec4(1.0); }', opacidad: 0.5 }
    });

    assert.equal(existsSync(join(dir, 'shaders', 'scan.frag')), true);
    const valRes = JSON.parse(await mcp.call('validar_composicion', {}));
    assert.equal(valRes.valido, true);
    assert.equal(valRes.resumen.preset, 'cyber-neon');
    assert.equal(valRes.resumen.capas, 1);

    const compGuardada = JSON.parse(readFileSync(join(dir, 'composicion.json'), 'utf8'));
    assert.equal(compGuardada.camara.zoom.keyframes.length, 2);
    assert.equal(compGuardada.capas[0].transform.opacidad.keyframes.length, 2);

    await assert.rejects(() => mcp.call('leer_composicion', { archivo: '../fuera.json' }), /escapa/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('composicion-mcp: servidor stdio JSON-RPC 2.0 real responde initialize, tools/list y tools/call', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-mcp-stdio-'));
  try {
    const proc = spawn(process.execPath, [MCP_SCRIPT], {
      env: { ...process.env, TRAMA_PROYECTO: dir },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    const respuestas = [];
    let buffer = '';
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const l of lines) if (l.trim()) respuestas.push(JSON.parse(l));
    });

    const enviar = (obj) => proc.stdin.write(JSON.stringify(obj) + '\n');
    enviar({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    enviar({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    enviar({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'aplicar_preset_look', arguments: { preset: 'kodak-warm' } } });
    enviar({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'validar_composicion', arguments: {} } });

    await new Promise((resolveDone, rejectDone) => {
      const timer = setTimeout(() => rejectDone(new Error('Timeout esperando respuestas MCP')), 5000);
      const check = setInterval(() => {
        if (respuestas.length >= 4) {
          clearInterval(check);
          clearTimeout(timer);
          resolveDone();
        }
      }, 20);
    });

    proc.kill();
    const porId = (id) => respuestas.find((r) => r.id === id);
    assert.equal(porId(1).result.serverInfo.name, 'compositor-trama');
    assert.equal(porId(2).result.tools.length, HERRAMIENTAS_MCP.length);
    assert.equal(JSON.parse(porId(3).result.content[0].text).preset, 'kodak-warm');
    assert.equal(JSON.parse(porId(4).result.content[0].text).valido, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
