import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { CATALOGO_INTERFAZ } from '../resources/motor/interfaz/catalogo.mjs';
import {
  estiloDeMotor,
  capacidadesNativas,
  validarInterfaz,
  resolverCapacidades,
  ajustarDuracion,
  valoresCamposPorDefecto,
  normalizarValoresCampos,
  resumenCatalogoParaIA,
  EJEMPLO_INTERFAZ
} from '../resources/motor/interfaz/capacidades.mjs';

const CLI = fileURLToPath(new URL('../resources/motor/interfaz/validar-cli.mjs', import.meta.url));

test('estiloDeMotor maps every motorBase and returns null for unknown ones', () => {
  assert.equal(estiloDeMotor('flujo'), 'motion-flujo');
  assert.equal(estiloDeMotor('personalizado'), 'libre');
  assert.equal(estiloDeMotor('video-propio'), 'video-propio');
  assert.equal(estiloDeMotor('explicativo'), 'explicativo-3d');
  assert.equal(estiloDeMotor('documental'), 'documental-ev1');
  assert.equal(estiloDeMotor('no-existe'), null);
});

test('capacidadesNativas reproduces the current per-style branches', () => {
  const esperado = {
    'explicativo-3d': { pps: 3.7, tripo: true, personaje: true, modo: 'guionado', origen: 'sintetica' },
    'el-diff': { pps: 3.7, tripo: true, personaje: true, modo: 'guionado', origen: 'sintetica' },
    'reel-collage': { pps: 3.7, tripo: true, personaje: true, modo: 'guionado', origen: 'sintetica' },
    'documental-ev1': { pps: 3.7, tripo: true, personaje: true, modo: 'guionado', origen: 'sintetica' },
    'tutorial-web': { pps: 2.35, tripo: false, personaje: false, modo: 'guionado', origen: 'sintetica' },
    'motion-flujo': { pps: 2.75, tripo: false, personaje: false, modo: 'guionado', origen: 'sintetica' },
    'cartoon-3d': { pps: 3.0, tripo: false, personaje: false, modo: 'guionado', origen: 'sintetica' },
    'video-propio': { pps: 2.6, tripo: false, personaje: true, modo: 'edicion', origen: 'grabacion' },
    libre: { pps: 2.8, tripo: false, personaje: true, modo: 'autonomo', origen: 'sintetica' }
  };
  for (const [id, e] of Object.entries(esperado)) {
    const cap = capacidadesNativas(id);
    assert.equal(cap.palabrasPorSegundo, e.pps, `${id} pps`);
    assert.equal(cap.controles.tripo3d, e.tripo, `${id} tripo3d`);
    assert.equal(cap.controles.personaje, e.personaje, `${id} personaje`);
    assert.equal(cap.controles.modoCreador, true, `${id} modoCreador`);
    assert.equal(cap.modo, e.modo, `${id} modo`);
    assert.equal(cap.voz.origen, e.origen, `${id} voz.origen`);
    assert.deepEqual(cap.etapas, { idea: true, guion: true });
    assert.deepEqual(cap.formatos, ['vertical', 'horizontal']);
    assert.deepEqual(cap.voz.modos, ['ai-studio', 'elevenlabs', 'voicestudio', 'custom-upload']);
    assert.deepEqual(cap.duracion.opciones, CATALOGO_INTERFAZ.duraciones);
  }
  assert.equal(capacidadesNativas('video-propio').entradas.grabacionesVideo, 'opcional');
  assert.equal(capacidadesNativas('explicativo-3d').entradas.grabacionesVideo, 'no');
});

test('capacidadesNativas returns a fresh object every call', () => {
  const a = capacidadesNativas('libre');
  a.formatos.push('cuadrado');
  a.controles.tripo3d = true;
  const b = capacidadesNativas('libre');
  assert.deepEqual(b.formatos, ['vertical', 'horizontal']);
  assert.equal(b.controles.tripo3d, false);
  assert.equal(CATALOGO_INTERFAZ.base.formatos.length, 2);
});

test('ajustarDuracion matches the studio rule when a native style is chosen', () => {
  const casos = [
    ['motion-flujo', 200, 45], ['motion-flujo', 120, 120],
    ['tutorial-web', 60, 480], ['tutorial-web', 300, 300], ['tutorial-web', 600, 600],
    ['cartoon-3d', 300, 60], ['video-propio', 240, 60], ['libre', 181, 60], ['libre', 180, 180],
    ['explicativo-3d', 900, 900], ['el-diff', 30, 30]
  ];
  for (const [id, actual, esperado] of casos) {
    assert.equal(ajustarDuracion(actual, capacidadesNativas(id)), esperado, `${id} ${actual}`);
  }
});

test('validarInterfaz accepts the catalog example and rejects every broken rule', () => {
  const ok = validarInterfaz(EJEMPLO_INTERFAZ, { motorBase: 'video-propio' });
  assert.equal(ok.valido, true, ok.problemas.join(' | '));
  assert.equal(ok.interfaz.camposPropios[0].destino, 'ambos');

  const mal = (obj, motorBase = 'flujo') => validarInterfaz(obj, { motorBase });
  const casos = [
    [{ colores: true }, /colores/],
    [{ etapas: { idea: true, extra: 1 } }, /etapas\.extra/],
    [{ modo: 'edicion' }, /motorBase/],
    [{ formatos: [] }, /formatos/],
    [{ formatos: ['cuadrado'] }, /formatos/],
    [{ voz: { modos: [] } }, /voz\.modos/],
    [{ voz: { requerida: 'siempre' } }, /voz\.requerida/],
    [{ voz: { origen: 'grabacion' } }, /video-propio/],
    [{ duracion: { min: 60, max: 30, defecto: 45 } }, /duracion/],
    [{ duracion: { min: 10, max: 120, defecto: 300 } }, /duracion/],
    [{ duracion: { min: 10, max: 120, defecto: 60, opciones: [30, 600] } }, /duracion\.opciones/],
    [{ palabrasPorSegundo: 9 }, /palabrasPorSegundo/],
    [{ placeholder: 'x'.repeat(201) }, /placeholder/],
    [{ version: 2 }, /version/],
    [{ camposPropios: [{ id: 'a-b', tipo: 'select', etiqueta: 'A', defecto: 'x' }] }, /opciones/],
    [{ camposPropios: [{ id: 'Mal Id', tipo: 'toggle', etiqueta: 'A', defecto: true }] }, /id/],
    [{ camposPropios: [
      { id: 'uno', tipo: 'toggle', etiqueta: 'A', defecto: true },
      { id: 'uno', tipo: 'toggle', etiqueta: 'B', defecto: false }
    ] }, /repetid/],
    [{ camposPropios: [{ id: 'nivel', tipo: 'select', etiqueta: 'Nivel', opciones: [{ valor: 'a', etiqueta: 'A' }, { valor: 'b', etiqueta: 'B' }], defecto: 'z' }] }, /defecto/],
    [{ camposPropios: [{ id: 'cuantos', tipo: 'numero', etiqueta: 'N', min: 1, max: 5, defecto: 9 }] }, /defecto/],
    [{ camposPropios: [{ id: 'activo', tipo: 'toggle', etiqueta: 'A', defecto: 'si' }] }, /defecto/],
    [{ camposPropios: [{ id: 'activo', tipo: 'boton', etiqueta: 'A', defecto: true }] }, /tipo/],
    ['no-objeto', /objeto/]
  ];
  for (const [obj, re] of casos) {
    const r = mal(obj);
    assert.equal(r.valido, false, `debería fallar: ${JSON.stringify(obj)}`);
    assert.ok(r.problemas.some((p) => re.test(p)), `${JSON.stringify(obj)} → ${r.problemas.join(' | ')}`);
    assert.deepEqual(r.interfaz, {});
  }
});

test('resolverCapacidades overrides only declared keys, replaces arrays and ignores invalid configs', () => {
  const cap = resolverCapacidades({
    motorBase: 'flujo',
    interfaz: { etapas: { idea: false }, formatos: ['vertical'], voz: { modos: ['custom-upload'], requerida: 'obligatoria' } }
  });
  assert.equal(cap.etapas.idea, false);
  assert.equal(cap.etapas.guion, true);
  assert.deepEqual(cap.formatos, ['vertical']);
  assert.deepEqual(cap.voz.modos, ['custom-upload']);
  assert.equal(cap.voz.origen, 'sintetica');
  assert.equal(cap.palabrasPorSegundo, 2.75);
  assert.equal(cap.modo, 'guionado');

  const invalido = resolverCapacidades({ motorBase: 'flujo', interfaz: { formatos: [] } });
  assert.deepEqual(invalido, capacidadesNativas('motion-flujo'));
  assert.deepEqual(resolverCapacidades({ motorBase: 'flujo', interfaz: null }), capacidadesNativas('motion-flujo'));
  assert.deepEqual(resolverCapacidades({ motorBase: 'desconocido', interfaz: null }), capacidadesNativas(null));
});

test('field values: defaults and normalization keep only declared, typed values', () => {
  const cap = resolverCapacidades({ motorBase: 'video-propio', interfaz: EJEMPLO_INTERFAZ });
  const defectos = valoresCamposPorDefecto(cap);
  assert.deepEqual(Object.keys(defectos).sort(), cap.camposPropios.map((c) => c.id).sort());
  const sel = cap.camposPropios.find((c) => c.tipo === 'select');
  const normal = normalizarValoresCampos(cap, { [sel.id]: 'no-existe', intruso: 1 });
  assert.equal(normal[sel.id], sel.defecto);
  assert.equal('intruso' in normal, false);
  const otra = sel.opciones[sel.opciones.length - 1].valor;
  assert.equal(normalizarValoresCampos(cap, { [sel.id]: otra })[sel.id], otra);

  const numCap = resolverCapacidades({ motorBase: 'flujo', interfaz: { camposPropios: [
    { id: 'cortes', tipo: 'numero', etiqueta: 'Cortes', min: 1, max: 10, defecto: 4 },
    { id: 'flash', tipo: 'toggle', etiqueta: 'Flash', defecto: false },
    { id: 'lema', tipo: 'texto', etiqueta: 'Lema', defecto: '' }
  ] } });
  assert.deepEqual(normalizarValoresCampos(numCap, { cortes: '7', flash: 'true', lema: 42 }), { cortes: 7, flash: true, lema: '42' });
  assert.deepEqual(normalizarValoresCampos(numCap, { cortes: 99 }), { cortes: 4, flash: false, lema: '' });
});

test('resumenCatalogoParaIA documents every capability and the example', () => {
  const texto = resumenCatalogoParaIA();
  for (const c of CATALOGO_INTERFAZ.capacidades) assert.ok(texto.includes(c.ruta), c.ruta);
  assert.ok(texto.includes('camposPropios'));
  assert.ok(texto.includes(JSON.stringify(EJEMPLO_INTERFAZ, null, 2)));
});

test('validar-cli exits 0 with OK for a valid file and 1 listing problems otherwise', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-interfaz-cli-'));
  try {
    const bueno = join(dir, 'bueno.json');
    const malo = join(dir, 'malo.json');
    const roto = join(dir, 'roto.json');
    writeFileSync(bueno, JSON.stringify(EJEMPLO_INTERFAZ));
    writeFileSync(malo, JSON.stringify({ formatos: [] }));
    writeFileSync(roto, '{ no es json');
    const ok = spawnSync(process.execPath, [CLI, bueno, 'video-propio'], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /^OK/);
    const ko = spawnSync(process.execPath, [CLI, malo, 'flujo'], { encoding: 'utf8' });
    assert.equal(ko.status, 1);
    assert.match(ko.stdout + ko.stderr, /formatos/);
    const ro = spawnSync(process.execPath, [CLI, roto, 'flujo'], { encoding: 'utf8' });
    assert.equal(ro.status, 1);
    assert.match(ro.stdout + ro.stderr, /JSON/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('grabacionesWeb: base y nativos en no, valores aceptados y motor no soportado', () => {
  for (const id of Object.values(CATALOGO_INTERFAZ.motorAEstilo)) assert.equal(capacidadesNativas(id).entradas.grabacionesWeb, 'no', id);
  for (const motorBase of ['flujo', 'explicativo', 'video-propio', 'personalizado']) {
    for (const v of ['no', 'ia-decide', 'siempre']) {
      const r = validarInterfaz({ entradas: { grabacionesWeb: v } }, { motorBase });
      assert.equal(r.valido, true, `${motorBase}/${v}: ${r.problemas.join(' | ')}`);
    }
  }
  assert.equal(resolverCapacidades({ motorBase: 'flujo', interfaz: { entradas: { grabacionesWeb: 'ia-decide' } } }).entradas.grabacionesWeb, 'ia-decide');
  const mal = validarInterfaz({ entradas: { grabacionesWeb: 'a-veces' } }, { motorBase: 'flujo' });
  assert.equal(mal.valido, false);
  for (const motorBase of ['cartoon-3d', 'documental', 'tutorial-web', undefined]) {
    const r = validarInterfaz({ entradas: { grabacionesWeb: 'siempre' } }, { motorBase });
    assert.equal(r.valido, false, String(motorBase));
    assert.ok(r.problemas.some((p) => p.includes('grabacionesWeb" no está disponible con el motor')), r.problemas.join(' | '));
  }
  assert.equal(validarInterfaz({ entradas: { grabacionesWeb: 'no' } }, { motorBase: 'cartoon-3d' }).valido, true);
  assert.ok(resumenCatalogoParaIA().includes('entradas.grabacionesWeb'));
});

test('paneles: un estilo activa los visores del proceso; por defecto ninguno y los nativos no cambian', () => {
  const base = capacidadesNativas(null);
  assert.deepEqual(base.paneles, { progreso: false, documentos: false, guionTecnico: false, narracion: false, tomas: false, fondos: false, color: false, material: false, archivos: false, mesa: false, referencias: false });
  const v = validarInterfaz({ paneles: { documentos: true, tomas: true } });
  assert.equal(v.valido, true, v.problemas.join(' '));
  const cap = resolverCapacidades({ motorBase: 'video-propio', interfaz: { paneles: { documentos: true, tomas: true } } });
  assert.equal(cap.paneles.documentos, true);
  assert.equal(cap.paneles.tomas, true);
  assert.equal(cap.paneles.fondos, false);
});

test('paneles.referencias: un estilo enciende las referencias de plano; por defecto apagadas', () => {
  assert.equal(validarInterfaz({ paneles: { referencias: true } }).valido, true);
  assert.equal(resolverCapacidades({ motorBase: 'personalizado', interfaz: { paneles: { referencias: true } } }).paneles.referencias, true);
  assert.equal(resolverCapacidades({ motorBase: 'personalizado', interfaz: {} }).paneles.referencias, false);
  assert.equal(validarInterfaz({ paneles: { referencias: 'si' } }).valido, false);
});

test('paneles: rechaza visores que no existen y valores que no son booleanos', () => {
  assert.equal(validarInterfaz({ paneles: { inventado: true } }).valido, false);
  assert.equal(validarInterfaz({ paneles: { tomas: 'si' } }).valido, false);
  assert.equal(validarInterfaz({ paneles: [] }).valido, false);
});

test('paneles: el catálogo que ve el arquitecto de estilos los documenta', () => {
  const txt = resumenCatalogoParaIA();
  for (const k of ['paneles.progreso', 'paneles.documentos', 'paneles.guionTecnico', 'paneles.narracion', 'paneles.tomas', 'paneles.fondos', 'paneles.color', 'paneles.material', 'paneles.archivos', 'paneles.mesa', 'paneles.referencias']) assert.match(txt, new RegExp(k.replace('.', '\\.')));
});

test('voz.edicionGrabacion: a style decides how the creator\'s own voice recording is edited', () => {
  for (const valor of ['tal-cual', 'limpiar', 'editar-y-alinear']) {
    const r = validarInterfaz({ voz: { edicionGrabacion: valor } }, { motorBase: 'compositor' });
    assert.equal(r.valido, true, `${valor} → ${r.problemas.join(' | ')}`);
  }
  const malo = validarInterfaz({ voz: { edicionGrabacion: 'recortar' } }, { motorBase: 'compositor' });
  assert.ok(malo.problemas.some((p) => /voz\.edicionGrabacion/.test(p)), malo.problemas.join(' | '));

  const cap = resolverCapacidades({ motorBase: 'compositor', interfaz: { voz: { edicionGrabacion: 'editar-y-alinear' } } });
  assert.equal(cap.voz.edicionGrabacion, 'editar-y-alinear');
  assert.deepEqual(cap.voz.modos, ['ai-studio', 'elevenlabs', 'voicestudio', 'custom-upload']);
  assert.ok(CATALOGO_INTERFAZ.capacidades.some((c) => c.ruta === 'voz.edicionGrabacion'));
});
