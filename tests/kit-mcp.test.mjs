import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearManejadorKitMcp, mcpKit } from '../resources/motor/kit/kit-mcp.mjs';
import { presetsIntegrados } from '../resources/motor/kit/catalogo.mjs';

async function conEntorno(fn) {
  const base = mkdtempSync(join(tmpdir(), 'trama-kitmcp-'));
  try { return await fn({ carpetaEstilo: join(base, 'estilo'), workspace: join(base, 'ws') }); } finally { rmSync(base, { recursive: true, force: true }); }
}

test('configurar_herramienta writes a valid kit.json and listar_herramientas shows it', () => conEntorno(async (e) => {
  const m = crearManejadorKitMcp(e);
  const sub = presetsIntegrados().find((p) => p.herramienta === 'subtitulos');
  const r = JSON.parse(await m.call('configurar_herramienta', { herramienta: 'subtitulos', config: { preset: sub.id } }));
  assert.equal(r.ok, true);
  const kit = JSON.parse(readFileSync(join(e.carpetaEstilo, 'kit.json'), 'utf8'));
  assert.equal(kit.version, 1);
  assert.equal(kit.herramientas.subtitulos.preset, sub.id);
  await m.call('configurar_herramienta', { herramienta: 'musica', config: { activo: false } });
  const l = JSON.parse(await m.call('listar_herramientas', {}));
  assert.equal(l.kit.herramientas.subtitulos.preset, sub.id);
  assert.equal(l.kit.herramientas.musica.activo, false);
  assert.ok(l.catalogo.includes('HERRAMIENTA subtitulos'));
}));

test('configurar_herramienta refuses invalid config with the validator message and writes nothing', () => conEntorno(async (e) => {
  const m = crearManejadorKitMcp(e);
  await assert.rejects(() => m.call('configurar_herramienta', { herramienta: 'subtitulos', config: { preset: 'no-existe' } }), /no existe el preset/);
  await assert.rejects(() => m.call('configurar_herramienta', { herramienta: 'inventada', config: {} }), /desconocida/);
  const l = JSON.parse(await m.call('listar_herramientas', {}));
  assert.deepEqual(l.kit.herramientas, {});
}));

test('clonar_preset creates a workspace preset usable by ver_presets and configurar_herramienta', () => conEntorno(async (e) => {
  const m = crearManejadorKitMcp(e);
  const origen = presetsIntegrados().find((p) => p.herramienta === 'subtitulos');
  const c = JSON.parse(await m.call('clonar_preset', { herramienta: 'subtitulos', desde: origen.id, id: 'mi-subtitulo', nombre: 'Mi subtítulo', cambios: {} }));
  assert.equal(c.preset.id, 'mi-subtitulo');
  const v = JSON.parse(await m.call('ver_presets', { herramienta: 'subtitulos' }));
  assert.ok(v.presets.some((p) => p.id === 'mi-subtitulo' && p.origen === 'usuario'));
  const r = JSON.parse(await m.call('configurar_herramienta', { herramienta: 'subtitulos', config: { preset: 'mi-subtitulo' } }));
  assert.equal(r.ok, true);
  await assert.rejects(() => m.call('clonar_preset', { herramienta: 'subtitulos', desde: 'nada', id: 'x', nombre: 'X' }), /No existe el preset/);
}));

test('guardar_aprendizaje and leer_aprendizajes go through the memory', () => conEntorno(async (e) => {
  const m = crearManejadorKitMcp(e);
  await m.call('guardar_aprendizaje', { texto: 'Nunca más de 3 colores en subtítulos.', herramienta: 'subtitulos' });
  const r = JSON.parse(await m.call('leer_aprendizajes', { herramienta: 'subtitulos' }));
  assert.ok(r.aprendizajes.some((a) => /3 colores/.test(a.texto)));
}));

test('mcpKit returns the stdio descriptor bound to the style folder and workspace', () => {
  const [d] = mcpKit({ carpetaEstilo: '/a', workspace: '/b' });
  assert.equal(d.name, 'kit-trama');
  assert.equal(d.env.TRAMA_KIT_ESTILO, '/a');
  assert.equal(d.env.TRAMA_KIT_WORKSPACE, '/b');
});
