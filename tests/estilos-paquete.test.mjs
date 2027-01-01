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
  importarEstiloZip,
  cambiarActivoEstilo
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
  motorBase: 'explicativo',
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
  assert.ok(MOTORES_BASE.includes('cine-secuencia'));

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

test('interfaz.json: el verificador la valida y lectura/listado exponen las capacidades resueltas', async () => {
  const base = { manifest: manifiestoValido(), skillMd: skillValido };
  const sinInterfaz = verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md'], interfaz: null });
  assert.equal(sinInterfaz.valido, true);
  assert.ok(sinInterfaz.checks.some((c) => c.nombre === 'Interfaz del estudio' && c.ok));
  assert.ok(sinInterfaz.avisos.some((a) => /interfaz\.json/.test(a)));

  const rota = verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md', 'interfaz.json'], interfaz: '__invalido__' });
  assert.equal(rota.valido, false);
  assert.ok(rota.errores.some((e) => /JSON válido/.test(e)));

  const invalida = verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md', 'interfaz.json'], interfaz: { formatos: [] } });
  assert.equal(invalida.valido, false);
  assert.ok(invalida.checks.some((c) => c.nombre === 'Interfaz del estudio' && !c.ok));

  const valida = verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md', 'interfaz.json'], interfaz: { formatos: ['vertical'] } });
  assert.equal(valida.valido, true, valida.errores.join(' | '));

  await conTmp(async (ws) => {
    await guardarEstiloUsuario(ws, {
      ...base,
      archivosExtra: [{ ruta: 'interfaz.json', datos: JSON.stringify({ etapas: { idea: false }, formatos: ['vertical'] }) }]
    });
    const leido = await leerEstiloUsuario(ws, 'documental-oscuro');
    assert.deepEqual(leido.interfaz, { etapas: { idea: false }, formatos: ['vertical'] });
    assert.equal(leido.capacidades.etapas.idea, false);
    assert.deepEqual(leido.capacidades.formatos, ['vertical']);
    assert.equal(leido.verificacion.valido, true);
    const [item] = await listarEstilosUsuario(ws);
    assert.equal(item.capacidades.etapas.idea, false);
    assert.equal(item.capacidades.palabrasPorSegundo, 3.7);
  });

  await conTmp(async (ws) => {
    await guardarEstiloUsuario(ws, { ...base, archivosExtra: [{ ruta: 'interfaz.json', datos: '{ roto' }] }).catch(() => {});
    const leido = await leerEstiloUsuario(ws, 'documental-oscuro');
    assert.equal(leido.interfaz, null);
    assert.equal(leido.verificacion.valido, false);
    assert.deepEqual(leido.capacidades.formatos, ['vertical', 'horizontal']);
  });
});

test('planificacion.json: el verificador la valida y leerEstiloUsuario la devuelve con valores por defecto', async () => {
  const base = { manifest: manifiestoValido(), skillMd: skillValido };
  const sin = verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md'], planificacion: null });
  assert.ok(sin.checks.some((c) => c.nombre === 'Planificación de escenas' && c.ok));
  const mala = verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md', 'planificacion.json'], planificacion: { tomas: { min: 4, max: 1 } } });
  assert.equal(mala.valido, false);
  const rota = verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md', 'planificacion.json'], planificacion: '__invalido__' });
  assert.equal(rota.valido, false);

  await conTmp(async (ws) => {
    await guardarEstiloUsuario(ws, { ...base, archivosExtra: [
      { ruta: 'skills/luz.md', datos: '# Luz' },
      { ruta: 'planificacion.json', datos: JSON.stringify({ reglas: ['skills/luz.md'], tomas: { min: 2, max: 3 } }) }
    ] });
    const leido = await leerEstiloUsuario(ws, 'documental-oscuro');
    assert.equal(leido.verificacion.valido, true, leido.verificacion.errores.join(' | '));
    assert.equal(leido.planificacion.activa, true);
    assert.deepEqual(leido.planificacion.tomas, { min: 2, max: 3 });
    assert.deepEqual(leido.planificacion.reglas, ['skills/luz.md']);
  });
  await conTmp(async (ws) => {
    await guardarEstiloUsuario(ws, base);
    assert.equal((await leerEstiloUsuario(ws, 'documental-oscuro')).planificacion, null);
  });
});

test('activo: ausente lista como true, cambiarActivoEstilo persiste, sobrevive a re-publicar y al zip', async () => {
  await conTmp(async (ws) => {
    await guardarEstiloUsuario(ws, { manifest: manifiestoValido(), skillMd: skillValido });
    assert.equal((await listarEstilosUsuario(ws))[0].activo, true);

    const m = await cambiarActivoEstilo(ws, 'documental-oscuro', false);
    assert.equal(m.activo, false);
    assert.equal((await listarEstilosUsuario(ws))[0].activo, false);
    assert.equal((await leerEstiloUsuario(ws, 'documental-oscuro')).manifest.activo, false);

    await guardarEstiloUsuario(ws, { manifest: manifiestoValido({ nombre: 'Otro nombre' }), skillMd: skillValido });
    assert.equal((await leerEstiloUsuario(ws, 'documental-oscuro')).manifest.activo, false);

    await conTmp(async (ws2) => {
      const zip = await exportarEstiloZip(ws, 'documental-oscuro');
      await importarEstiloZip(ws2, zip);
      assert.equal((await leerEstiloUsuario(ws2, 'documental-oscuro')).manifest.activo, false);
    });

    await assert.rejects(() => cambiarActivoEstilo(ws, 'no-existe', true), (e) => e.status === 404);
    await assert.rejects(() => cambiarActivoEstilo(ws, '../x', true), (e) => e.status === 404 || e.status === 400);
  });
});

test('validarManifiestoEstilo conserva activo booleano y sigue descartando otros campos desconocidos', () => {
  const v = validarManifiestoEstilo({ ...manifiestoValido(), activo: false, raro: 1 });
  assert.equal(v.manifest.activo, false);
  assert.equal('raro' in v.manifest, false);
  assert.equal(validarManifiestoEstilo({ ...manifiestoValido(), activo: 'si' }).manifest.activo, undefined);
});

test('verificarEstiloNativo estricto (estilos nuevos del Laboratorio) exige interfaz.json y reglas propias de planificación', () => {
  const base = { manifest: manifiestoValido(), skillMd: skillValido };
  const archivos = ['manifest.json', 'SKILL.md', 'planificacion.json', 'skills/luz.md'];
  // Without the flag (old or imported styles) the files stay optional.
  assert.equal(verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md'] }).valido, true);

  const vacio = verificarEstiloNativo({ ...base, archivos: ['manifest.json', 'SKILL.md'], estricto: true });
  assert.equal(vacio.valido, false);
  assert.ok(vacio.errores.some((e) => /Falta interfaz\.json/.test(e)));
  assert.ok(vacio.errores.some((e) => /Falta planificacion\.json/.test(e)));

  const sinReglas = verificarEstiloNativo({ ...base, archivos, interfaz: {}, planificacion: { tomas: { min: 1, max: 4 } }, estricto: true });
  assert.equal(sinReglas.valido, false);
  assert.ok(sinReglas.errores.some((e) => /reglas propias/.test(e)));
  assert.equal(sinReglas.errores.some((e) => /Falta (interfaz|planificacion)/.test(e)), false);

  const completo = verificarEstiloNativo({ ...base, archivos, interfaz: {}, planificacion: { reglas: ['skills/luz.md'] }, estricto: true });
  assert.equal(completo.valido, true, completo.errores.join(' | '));
});
