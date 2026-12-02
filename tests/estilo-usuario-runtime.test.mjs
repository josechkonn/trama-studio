import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { guardarEstiloUsuario } from '../resources/motor/estilos-paquete.mjs';
import { seccionEstiloUsuario } from '../resources/motor/estilo-usuario-runtime.mjs';

const esc = (t) => t.replace(/[\\/.]/g, '\\$&');

const manifest = {
  schemaVersion: 1, id: 'cine-noir', nombre: 'Cine Noir', descripcion: 'Cinematográfico de contraste duro.', motorBase: 'flujo',
  etapas: [
    { nombre: 'Croquis', listo: 'croquis/*.png', fase: 'guion', secciones: [
      { nombre: 'Composición', tipo: 'reglas', archivo: 'skills/composicion.md' },
      { nombre: 'Boceto por escena', tipo: 'croquis', instrucciones: 'Plano y emoción por escena.' }
    ] },
    { nombre: 'Video', listo: 'videos/**/*.mp4', fase: 'video' }
  ]
};
const skillMd = '---\nname: cine-noir\ndescription: Cine.\n---\n\n## Formato\nVertical y horizontal.';

test('seccionEstiloUsuario entrega al director el paquete, sus etapas en orden y sus secciones', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await guardarEstiloUsuario(ws, { manifest, skillMd, archivosExtra: [{ ruta: 'skills/composicion.md', datos: '# Regla de tercios' }] });
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/app/motor', skillsDir: '/app/skills' });
    assert.match(s, /Cine Noir/);
    assert.match(s, new RegExp(join(ws, 'estilos-usuario', 'cine-noir', 'SKILL.md').replace(/[\\/.]/g, '\\$&')));
    assert.ok(s.indexOf('1. Croquis') < s.indexOf('2. Video'));
    assert.match(s, new RegExp(esc(join(ws, 'estilos-usuario', 'cine-noir', 'skills/composicion.md'))));
    assert.match(s, new RegExp(esc(join('/app/motor', 'video-propio', 'croquis.mjs'))));
    assert.equal(await seccionEstiloUsuario({ workspace: ws, id: 'no-existe' }), '');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('seccionEstiloUsuario no menciona la herramienta de croquis si el estilo no la usa', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await guardarEstiloUsuario(ws, { manifest: { ...manifest, etapas: [manifest.etapas[1]] }, skillMd });
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/app/motor', skillsDir: '/app/skills' });
    assert.doesNotMatch(s, /croquis\.mjs/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('las secciones check con script se ejecutan durante la producción', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await guardarEstiloUsuario(ws, {
      manifest: { ...manifest, etapas: [{ nombre: 'Video', listo: 'videos/**/*.mp4', fase: 'video', secciones: [{ nombre: 'Color', tipo: 'check', archivo: 'checks/color.py' }] }] },
      skillMd,
      archivosExtra: [{ ruta: 'checks/color.py', datos: 'print(1)' }]
    });
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, new RegExp(`ejecuta: python3 "${esc(join(ws, 'estilos-usuario', 'cine-noir', 'checks/color.py'))}"`));
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
