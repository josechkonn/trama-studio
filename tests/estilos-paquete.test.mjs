import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { crearZip, extraerZip } from '../resources/motor/estilos-zip.mjs';
import {
  MOTORES_BASE,
  validarManifiestoEstilo,
  guardarEstiloUsuario,
  listarEstilosUsuario,
  leerEstiloUsuario,
  eliminarEstiloUsuario,
  verificarEstiloNativo,
  exportarEstiloZip,
  inspeccionarEstiloZip,
  importarEstiloZip
} from '../resources/motor/estilos-paquete.mjs';

function conTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'trama-estilo-test-'));
  return Promise.resolve().then(() => fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
}

const manifiestoValido = (extra = {}) => ({
  schemaVersion: 1,
  id: 'documental-oscuro',
  nombre: 'Documental Oscuro',
  descripcion: 'Ritmo rápido con tipografía condensada y alto contraste.',
  motorBase: 'documental',
  etapas: [
    { nombre: 'Guion', listo: 'guion.md', fase: 'guion' },
    { nombre: 'Video', listo: 'out/final.mp4', fase: 'video' }
  ],
  ...extra
});

const skillValido = `---
name: documental-oscuro
description: Documental oscuro con ritmo rápido.
---

# Documental Oscuro

## Formato
Soporta vertical (9:16) y horizontal (16:9).
`;

test('crearZip y extraerZip preservan rutas UTF-8, subdirectorios y contenido binario/texto', () => {
  const entradas = [
    { ruta: 'manifest.json', datos: '{"ok":true,"nombre":"Diseño ágil"}' },
    { ruta: 'sub/SKILL.md', datos: skillValido },
    { ruta: 'assets/bin.dat', datos: Buffer.from([0, 1, 2, 255, 128, 64]) }
  ];
  const zip = crearZip(entradas);
  assert.ok(Buffer.isBuffer(zip));
  const extraidas = extraerZip(zip);
  assert.equal(extraidas.length, 3);
  assert.equal(extraidas.find((e) => e.ruta === 'manifest.json').datos.toString('utf8'), '{"ok":true,"nombre":"Diseño ágil"}');
  assert.equal(extraidas.find((e) => e.ruta === 'sub/SKILL.md').datos.toString('utf8'), skillValido);
  assert.deepEqual(extraidas.find((e) => e.ruta === 'assets/bin.dat').datos, Buffer.from([0, 1, 2, 255, 128, 64]));
});

test('extraerZip rechaza path traversal, rutas absolutas y bytes nulos', () => {
  const maloRel = crearZip([{ ruta: '../evil.js', datos: 'console.log(1)' }], { omitirValidacionRuta: true });
  assert.throws(() => extraerZip(maloRel), /ruta insegura|traversal/i);

  const maloAbs = crearZip([{ ruta: '/etc/passwd', datos: 'x' }], { omitirValidacionRuta: true });
  assert.throws(() => extraerZip(maloAbs), /ruta insegura|absoluta/i);

  const maloNull = crearZip([{ ruta: 'a\0b.txt', datos: 'x' }], { omitirValidacionRuta: true });
  assert.throws(() => extraerZip(maloNull), /ruta insegura|inválida/i);
});

test('validarManifiestoEstilo valida campos requeridos y rechaza IDs o motorBase inválidos', () => {
  const ok = validarManifiestoEstilo(manifiestoValido());
  assert.equal(ok.valido, true);
  assert.equal(ok.problemas.length, 0);
  assert.ok(MOTORES_BASE.includes('flujo'));
  assert.ok(MOTORES_BASE.includes('cartoon-3d'));

  const badId = validarManifiestoEstilo(manifiestoValido({ id: '../hack' }));
  assert.equal(badId.valido, false);

  const badMotor = validarManifiestoEstilo(manifiestoValido({ motorBase: 'motor-inexistente' }));
  assert.equal(badMotor.valido, false);
});

test('guardarEstiloUsuario, listarEstilosUsuario, leerEstiloUsuario y eliminarEstiloUsuario operan en <workspace>/estilos-usuario', async () => {
  await conTmp(async (ws) => {
    const guardado = await guardarEstiloUsuario(ws, {
      manifest: manifiestoValido(),
      skillMd: skillValido
    });
    assert.equal(guardado.manifest.id, 'documental-oscuro');

    const lista = await listarEstilosUsuario(ws);
    assert.equal(lista.length, 1);
    assert.equal(lista[0].id, 'documental-oscuro');

    const leido = await leerEstiloUsuario(ws, 'documental-oscuro');
    assert.equal(leido.manifest.nombre, 'Documental Oscuro');
    assert.ok(leido.skillMd.includes('## Formato'));

    const eliminado = await eliminarEstiloUsuario(ws, 'documental-oscuro');
    assert.equal(eliminado, true);
    assert.equal((await listarEstilosUsuario(ws)).length, 0);
  });
});

test('exportarEstiloZip, inspeccionarEstiloZip e importarEstiloZip aplican la compuerta containsCode', async () => {
  await conTmp(async (wsOrigen) => {
    await conTmp(async (wsDestino) => {
      // 1. Estilo declarativo (sin código)
      await guardarEstiloUsuario(wsOrigen, {
        manifest: manifiestoValido({ id: 'estilo-declarativo' }),
        skillMd: skillValido
      });
      const zipDeclarativo = await exportarEstiloZip(wsOrigen, 'estilo-declarativo');
      const infoDecl = inspeccionarEstiloZip(zipDeclarativo);
      assert.equal(infoDecl.containsCode, false);
      assert.equal(infoDecl.manifest.id, 'estilo-declarativo');

      const impDecl = await importarEstiloZip(wsDestino, zipDeclarativo, { aceptarCodigo: false });
      assert.equal(impDecl.manifest.id, 'estilo-declarativo');

      // 2. Estilo con código en plantilla/ o checks/
      await guardarEstiloUsuario(wsOrigen, {
        manifest: manifiestoValido({ id: 'estilo-con-codigo' }),
        skillMd: skillValido,
        archivosExtra: [
          { ruta: 'plantilla/Escena.tsx', datos: 'export const Escena = () => null;' },
          { ruta: 'checks/verificar.mjs', datos: 'export default () => ({ ok: true });' }
        ]
      });
      const zipCodigo = await exportarEstiloZip(wsOrigen, 'estilo-con-codigo');
      const infoCod = inspeccionarEstiloZip(zipCodigo);
      assert.equal(infoCod.containsCode, true);

      await assert.rejects(
        () => importarEstiloZip(wsDestino, zipCodigo, { aceptarCodigo: false }),
        /contiene código|confirmación/i
      );

      const impCod = await importarEstiloZip(wsDestino, zipCodigo, { aceptarCodigo: true });
      assert.equal(impCod.manifest.id, 'estilo-con-codigo');
      assert.equal(impCod.manifest.containsCode, true);
    });
  });
});

test('verificarEstiloNativo valida manifest, frontmatter de SKILL.md, Formato y fases sin ejecutar scripts', () => {
  const resOk = verificarEstiloNativo({
    manifest: manifiestoValido(),
    skillMd: skillValido,
    archivos: ['manifest.json', 'SKILL.md']
  });
  assert.equal(resOk.valido, true);
  assert.equal(resOk.errores.length, 0);
  assert.equal(resOk.containsCode, false);

  const resMal = verificarEstiloNativo({
    manifest: manifiestoValido({ etapas: [] }),
    skillMd: '# Sin frontmatter ni formato',
    archivos: ['manifest.json', 'SKILL.md', 'plantilla/Scene.tsx']
  });
  assert.equal(resMal.valido, false);
  assert.ok(resMal.errores.length >= 2);
  assert.equal(resMal.containsCode, true);
});

test('validarManifiestoEstilo conserva secciones por etapa y exige rutas seguras', () => {
  const ok = validarManifiestoEstilo(manifiestoValido({
    etapas: [{
      nombre: 'Croquis', listo: 'croquis/*.png', fase: 'guion',
      secciones: [
        { nombre: 'Composición', tipo: 'reglas', archivo: 'skills/composicion.md' },
        { nombre: 'Boceto', tipo: 'croquis', instrucciones: 'Un croquis por escena.' }
      ]
    }]
  }));
  assert.equal(ok.valido, true, ok.problemas.join(' '));
  assert.deepEqual(ok.manifest.etapas[0].secciones.map((s) => s.tipo), ['reglas', 'croquis']);
  assert.equal(ok.manifest.etapas[0].secciones[0].archivo, 'skills/composicion.md');

  const malo = validarManifiestoEstilo(manifiestoValido({
    etapas: [{ nombre: 'X', listo: 'x.md', fase: 'guion', secciones: [{ nombre: 'Fuga', archivo: '../fuera.md' }] }]
  }));
  assert.equal(malo.valido, false);
  assert.match(malo.problemas.join(' '), /Fuga/);
});

test('verificarEstiloNativo marca secciones que apuntan a archivos inexistentes', () => {
  const manifest = manifiestoValido({
    etapas: [{ nombre: 'Guion', listo: 'guion.md', fase: 'guion', secciones: [{ nombre: 'Color', archivo: 'skills/color.md' }] }]
  });
  const falta = verificarEstiloNativo({ manifest, skillMd: skillValido, archivos: ['manifest.json', 'SKILL.md'] });
  assert.equal(falta.valido, false);
  assert.match(falta.errores.join(' '), /skills\/color\.md/);
  const esta = verificarEstiloNativo({ manifest, skillMd: skillValido, archivos: ['manifest.json', 'SKILL.md', 'skills/color.md'] });
  assert.equal(esta.valido, true, esta.errores.join(' '));
});

test('guardarEstiloUsuario elimina los archivos que el borrador quitó', async () => {
  await conTmp(async (ws) => {
    await guardarEstiloUsuario(ws, { manifest: manifiestoValido(), skillMd: skillValido, archivosExtra: [{ ruta: 'skills/viejo.md', datos: 'x' }] });
    const res = await guardarEstiloUsuario(ws, { manifest: manifiestoValido(), skillMd: skillValido, archivosExtra: [], eliminar: ['skills/viejo.md', '../nada.md'] });
    assert.equal(res.archivos.includes('skills/viejo.md'), false);
    const leido = await leerEstiloUsuario(ws, 'documental-oscuro');
    assert.equal(leido.archivos.includes('skills/viejo.md'), false);
  });
});

test('guardarEstiloUsuario desde una carpeta replica el paquete completo (binarios incluidos) y quita lo que ya no está', async () => {
  const { writeFileSync, mkdirSync, readFileSync, existsSync } = await import('node:fs');
  await conTmp(async (ws) => {
    await guardarEstiloUsuario(ws, { manifest: manifiestoValido(), skillMd: skillValido, archivosExtra: [{ ruta: 'skills/viejo.md', datos: 'x' }] });
    const origen = join(ws, 'borrador');
    mkdirSync(join(origen, 'modelos'), { recursive: true });
    writeFileSync(join(origen, 'manifest.json'), JSON.stringify(manifiestoValido()));
    writeFileSync(join(origen, 'SKILL.md'), skillValido);
    writeFileSync(join(origen, 'modelos', 'camara.glb'), Buffer.from([1, 2, 3]));
    const res = await guardarEstiloUsuario(ws, { manifest: manifiestoValido(), skillMd: skillValido, origenDir: origen });
    const dest = join(ws, 'estilos-usuario', 'documental-oscuro');
    assert.deepEqual([...readFileSync(join(dest, 'modelos', 'camara.glb'))], [1, 2, 3]);
    assert.equal(existsSync(join(dest, 'skills', 'viejo.md')), false);
    assert.ok(res.archivos.includes('modelos/camara.glb'));
  });
});
