import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import {
  CATALOGO_KIT, HERRAMIENTAS_KIT, kitPorDefecto, validarKit, resolverKit, resumenKitParaIA,
  presetsIntegrados, validarPreset, listarPresets, guardarPresetUsuario, presetsDeWorkspace
} from '../resources/motor/kit/catalogo.mjs';
import { filtroColor, filtroTexturas, transicionesDe, filtroPlano, frasesDe, subtitulosAss, eventosSonido } from '../resources/motor/montaje-material/acabado.mjs';
import { perfilDe, perfilConKit, idPerfilConKit } from '../resources/motor/sonido/perfiles.mjs';
import { elegirMusicaLibre } from '../resources/motor/montaje-material/musica-auto.mjs';
import { leerEstiloUsuario } from '../resources/motor/estilos-paquete.mjs';

const conTmp = async (fn) => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'kit-estilos-test-'));
  try { return await fn(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
};
const palabras = (texto, desde = 0, paso = 0.3) => texto.split(' ').map((t, i) => ({ text: t, start: desde + i * paso, end: desde + i * paso + 0.25 }));
const kit = (herramientas) => ({ version: 1, herramientas });

test('catalog: every tool has a description and the built-in presets are valid and cover the required ids', () => {
  assert.deepEqual(HERRAMIENTAS_KIT, ['subtitulos', 'color', 'transiciones', 'ritmo', 'musica', 'sfx']);
  for (const h of HERRAMIENTAS_KIT) assert.ok(CATALOGO_KIT[h].descripcion.length > 10);
  const ids = presetsIntegrados().map((p) => `${p.herramienta}/${p.id}`);
  for (const esperado of ['subtitulos/cinetico-espacio', 'subtitulos/franja-limpia', 'subtitulos/minimo', 'color/cine-filmico', 'color/natural', 'color/contraste-alto', 'transiciones/cine', 'transiciones/cortes-secos', 'ritmo/legible', 'musica/auto-por-modo', 'sfx/cine', 'sfx/sutil']) assert.ok(ids.includes(esperado), esperado);
  for (const p of presetsIntegrados()) assert.equal(validarPreset(p).valido, true, `${p.herramienta}/${p.id}: ${validarPreset(p).problemas}`);
  // El preset Cine es el equilibrio por defecto del estilo: mismos niveles y el mismo espaciado.
  const cine = presetsIntegrados().find((p) => p.herramienta === 'sfx' && p.id === 'cine');
  const sfx = kitPorDefecto().sfx;
  for (const id of ['whoosh', 'swish', 'golpe', 'ding']) assert.equal(cine.valores.efectos[id].vol, sfx.efectos[id].vol, id);
  assert.equal(cine.valores.separacionDing, sfx.separacionDing);
  assert.match(resumenKitParaIA(), /HERRAMIENTA subtitulos[\s\S]*cinetico-espacio/);
});

test('validarKit accepts a valid kit', () => {
  const r = validarKit(kit({ subtitulos: { preset: 'franja-limpia', colores: { acento: '#ff0000' } }, color: { activo: false }, sfx: { efectos: { ding: { vol: 0.1 } } } }));
  assert.equal(r.valido, true, r.problemas.join(' '));
  assert.equal(r.kit.herramientas.color.activo, false);
});

test('validarKit rejects an unknown tool', () => {
  const r = validarKit(kit({ holograma: {} }));
  assert.equal(r.valido, false);
  assert.match(r.problemas[0], /herramienta desconocida «holograma»/);
  assert.equal(r.kit, null);
});

test('validarKit rejects an unknown preset id', () => {
  const r = validarKit(kit({ color: { preset: 'no-existe' } }));
  assert.equal(r.valido, false);
  assert.match(r.problemas.join(' '), /color\.preset: no existe el preset «no-existe»/);
});

test('validarKit rejects an out-of-range number', () => {
  const r = validarKit(kit({ color: { saturacion: 5 }, ritmo: { planoMinimo: 'rápido' } }));
  assert.equal(r.valido, false);
  assert.match(r.problemas.join(' '), /color\.saturacion: 5 fuera de rango/);
  assert.match(r.problemas.join(' '), /ritmo\.planoMinimo: debe ser un número/);
});

test('validarKit rejects a bad hex colour and an unknown parameter', () => {
  const r = validarKit(kit({ subtitulos: { colores: { acento: 'amarillo' }, grosor: 3 } }));
  assert.equal(r.valido, false);
  assert.match(r.problemas.join(' '), /subtitulos\.colores\.acento: debe ser un color HEX/);
  assert.match(r.problemas.join(' '), /subtitulos\.grosor: parámetro desconocido/);
});

test('resolverKit: no kit gives today\'s defaults, even for an invalid kit', () => {
  assert.deepEqual(resolverKit(null), kitPorDefecto());
  assert.deepEqual(resolverKit(kit({ holograma: {} })), kitPorDefecto());
  assert.equal(kitPorDefecto().subtitulos.colores.acento, '#E6F03C');
  assert.equal(kitPorDefecto().color.saturacion, 0.84);
});

test('resolverKit: the preset values and the style overrides merge over the defaults', () => {
  const r = resolverKit(kit({ subtitulos: { preset: 'minimo', colores: { base: '#EEEEEE' } }, ritmo: { preset: 'legible', planoMinimo: 0.6 } }));
  assert.equal(r.subtitulos.colocacion, 'franja');
  assert.equal(r.subtitulos.colores.base, '#EEEEEE');
  assert.equal(r.subtitulos.colores.acento, '#FFFFFF');
  assert.equal(r.subtitulos.colores.cajaOscura, '#141414');
  assert.equal(r.subtitulos.fuentes.media, 'Poppins SemiBold');
  assert.equal(r.ritmo.planoMinimo, 0.6);
  assert.equal(r.ritmo.narradoMinimo, 0.8);
  assert.deepEqual(r.musica, kitPorDefecto().musica);
});

test('resolverKit: {activo:false} disables a tool', () => {
  const r = resolverKit(kit({ subtitulos: { activo: false }, sfx: { activo: false } }));
  assert.equal(r.subtitulos.activo, false);
  assert.equal(r.sfx.activo, false);
  assert.equal(r.color.activo, true);
});

test('workspace presets: guardarPresetUsuario writes, listarPresets returns it and a kit can use it', async () => {
  await conTmp(async (ws) => {
    const guardado = await guardarPresetUsuario(ws, 'subtitulos', { id: 'mi-franja', nombre: 'Mi franja', descripcion: 'x', valores: { colocacion: 'franja', colores: { acento: '#00FF00' } } });
    assert.equal(guardado.herramienta, 'subtitulos');
    const lista = await listarPresets('subtitulos', { workspace: ws });
    const propio = lista.find((p) => p.id === 'mi-franja');
    assert.equal(propio.origen, 'usuario');
    assert.ok(lista.some((p) => p.id === 'cinetico-espacio' && p.origen === 'integrado'));
    assert.equal((await listarPresets('color', { workspace: ws })).some((p) => p.id === 'mi-franja'), false);
    const presets = await presetsDeWorkspace(ws);
    assert.equal(validarKit(kit({ subtitulos: { preset: 'mi-franja' } }), { presets }).valido, true);
    assert.equal(resolverKit(kit({ subtitulos: { preset: 'mi-franja' } }), { presets }).subtitulos.colores.acento, '#00FF00');
    assert.equal(validarKit(kit({ subtitulos: { preset: 'mi-franja' } })).valido, false);
  });
});

test('workspace presets: an id that clashes with a built-in one and invalid presets are rejected', async () => {
  await conTmp(async (ws) => {
    await assert.rejects(guardarPresetUsuario(ws, 'color', { id: 'natural', nombre: 'x', valores: {} }), /ya lo usa un preset integrado/);
    await assert.rejects(guardarPresetUsuario(ws, 'color', { id: 'Mayus_cula', nombre: 'x', valores: {} }), /id: solo minúsculas/);
    await assert.rejects(guardarPresetUsuario(ws, 'color', { id: 'raro', nombre: 'x', valores: { saturacion: 9 } }), /fuera de rango/);
    await assert.rejects(guardarPresetUsuario(ws, '../fuera', { id: 'raro', nombre: 'x', valores: {} }), /herramienta desconocida/);
    assert.deepEqual((await listarPresets('color', { workspace: ws })).filter((p) => p.origen === 'usuario'), []);
  });
});

// ───────────────────────── acabado with config ─────────────────────────

const frase = (texto, plano = 0) => frasesDe(palabras(texto), [{ inicio: 0 }, { inicio: 100 }], {}).map((f) => ({ ...f, plano }));
const lado = { modo: 'lateral', cajas: [{ x0: 0.05, y0: 0.2, x1: 0.4, y1: 0.7, alinear: 'centro' }] };
const posiciones = (ass) => [...ass.matchAll(/\\pos\((\d+),(\d+)\)/g)].map((m) => [Number(m[1]), Number(m[2])]);

test('acabado defaults: no config reproduces the original filters, so nothing changes without a kit', () => {
  assert.deepEqual(filtroColor({ k: 3200, contraste: 'alto' }), filtroColor({ k: 3200, contraste: 'alto' }, kitPorDefecto().color));
  assert.equal(filtroTexturas(), "format=gbrp,split[base][brillo];[brillo]curves=all='0/0 0.7/0 1/1',gblur=sigma=24[halo];[base][halo]blend=all_mode=screen:all_opacity=0.18,format=yuv420p,vignette=angle=PI/5.5,noise=alls=6:allf=t");
  assert.equal(filtroColor(null)[0], "curves=all='0/0.04 0.25/0.23 0.75/0.75 1/0.93'");
  assert.equal(filtroColor(null)[1], 'eq=contrast=1.03:saturation=0.84');
  assert.equal(filtroColor({ contraste: 'alto' })[1], 'eq=contrast=1.08:saturation=0.84');
  assert.equal(filtroColor({ contraste: 'bajo' })[1], 'eq=contrast=0.97:saturation=0.84');
});

test('acabado: colocacion franja puts every phrase in the lower band, whatever the shot composition', () => {
  const frases = frase('esto cambia absolutamente todo hoy mismo');
  const base = { frases, composiciones: [lado], ancho: 1920, alto: 1080 };
  const espacio = posiciones(subtitulosAss(base));
  const franja = posiciones(subtitulosAss({ ...base, config: { colocacion: 'franja' } }));
  assert.ok(espacio.some(([x]) => x < 1920 * 0.45), 'espacio uses the free side');
  assert.ok(franja.length > 0);
  for (const [x, y] of franja) { assert.ok(x > 1920 * 0.3 && x < 1920 * 0.7, `x ${x}`); assert.ok(y >= 1080 * 0.58, `y ${y}`); }
});

test('acabado: colocacion ninguno (or activo:false) yields no Dialogue lines', () => {
  const base = { frases: frase('esto cambia absolutamente todo'), titulos: [{ lineas: ['TÍTULO'], inicio: 50, fin: 53, plano: 0 }], composiciones: [lado], ancho: 1920, alto: 1080 };
  assert.match(subtitulosAss(base), /Dialogue:/);
  assert.doesNotMatch(subtitulosAss({ ...base, config: { colocacion: 'ninguno' } }), /Dialogue:/);
  assert.doesNotMatch(subtitulosAss({ ...base, config: { activo: false } }), /Dialogue:/);
  assert.match(subtitulosAss({ ...base, config: { titulosGuion: 'nunca' } }).split('[Events]')[1], /Dialogue:/);
  assert.doesNotMatch(subtitulosAss({ ...base, frases: [], config: { titulosGuion: 'nunca' } }), /Dialogue:/);
});

test('acabado: a custom accent colour, font and entry style appear in the ASS', () => {
  const base = { frases: frase('esto cambia absolutamente todo'), composiciones: [lado], ancho: 1920, alto: 1080 };
  const porDefecto = subtitulosAss(base);
  assert.match(porDefecto, /\\c&H3CF0E6&/);
  const propio = subtitulosAss({ ...base, config: { colores: { acento: '#FF8800' }, fuentes: { fuerte: 'Poppins Black' }, entrada: 'corte' } });
  assert.match(propio, /\\c&H0088FF&/);
  assert.doesNotMatch(propio, /\\c&H3CF0E6&/);
  assert.match(propio, /\\fnPoppins Black/);
  assert.doesNotMatch(propio, /\\blur14/);
  assert.match(porDefecto, /\\blur14/);
});

test('acabado: maxPalabras and fraseMinima shape the phrases', () => {
  const words = palabras('uno dos tres cuatro cinco seis siete ocho', 0, 0.2);
  assert.ok(frasesDe(words, [], { maxPalabras: 2 }).length > frasesDe(words, [], {}).length);
  assert.ok(frasesDe(palabras('hola', 0, 0.2), [], { fraseMinima: 2 })[0].fin >= 2);
});

test('acabado: the colour config changes the curves and saturation filter string and the textures', () => {
  const natural = resolverKit(kit({ color: { preset: 'natural' } })).color;
  const f = filtroColor({ k: 3200 }, natural);
  assert.match(f[0], /0\/0\.01 .* 1\/0\.98/);
  assert.match(f[1], /saturation=0\.97/);
  assert.match(f.join(','), /colortemperature=temperature=3200:mix=0\.15/);
  assert.doesNotMatch(filtroColor({ k: 3200 }, { temperaturaEscena: false }).join(','), /colortemperature/);
  assert.deepEqual(filtroColor({ k: 3200 }, { activo: false }), []);
  assert.equal(filtroTexturas(natural), 'null');
  assert.equal(filtroTexturas({ halacion: 0, grano: 0 }), 'vignette=angle=PI/5.5');
  assert.equal(filtroTexturas({ activo: false }), 'null');
});

test('acabado: transiciones activo:false makes every cut a hard cut; flash and barrido can be switched off', () => {
  const planos = [
    { duracion: 1, escena: 'E1', transicion: 'smash cut' }, { duracion: 1, escena: 'E2', transicion: 'whip pan' },
    { duracion: 1, escena: 'E2', transicion: '' }, { duracion: 1, escena: 'E3' }
  ];
  assert.deepEqual(transicionesDe(planos), [null, 'flash', 'barrido', 'desenfoque']);
  assert.deepEqual(transicionesDe(planos, { activo: false }), [null, 'corte', 'corte', 'corte']);
  assert.deepEqual(transicionesDe(planos, { flash: false, barrido: false, alternarDesenfoque: false }), [null, 'corte', 'corte', 'corte']);
});

test('acabado: fotogramas and push-in amounts come from the transitions config', () => {
  const base = { duracion: 2, entrada: 'desenfoque', salida: null, ancho: 1920, alto: 1080 };
  const cuenta = (f) => f.filter((x) => x.startsWith('gblur')).length;
  assert.equal(cuenta(filtroPlano(base)), 3);
  assert.equal(cuenta(filtroPlano({ ...base, config: { fotogramas: 5 } })), 5);
  assert.match(filtroPlano(base)[0], /1\+0\.03\*t/);
  assert.match(filtroPlano({ ...base, config: { empuje: { largo: 0.1 } } })[0], /1\+0\.1\*t/);
  assert.equal(filtroPlano({ ...base, config: { empuje: { largo: 0 } } }).some((x) => x.startsWith('scale')), false);
});

test('acabado: sfx suena solo en cambios visuales deliberados y espacia los acentos automáticos', () => {
  const planos = [{ inicio: 0, escena: 'E1' }, { inicio: 2, escena: 'E2' }, { inicio: 4, escena: 'E2' }, { inicio: 6, escena: 'E2' }];
  const frases = frasesDe([...palabras('importante resultado', 0, 0.5), ...palabras('increíble descubrimiento', 3, 0.5)], planos);
  const base = { planos, transiciones: [null, 'desenfoque', 'flash', 'desenfoque'], frases };
  // Las palabras ya no suenan solas: un desenfoque solo tiene aire cuando cambia de escena de verdad.
  assert.deepEqual(eventosSonido(base).map((e) => [e.ancla, e.tipo]), [[2, 'transicion'], [4, 'golpe']]);
  assert.deepEqual(eventosSonido({ ...base, config: { activo: false } }), []);
  // Espaciado: dos acentos automáticos más juntos que separacionDing no se acumulan.
  const flashes = { planos: [{ inicio: 0 }, { inicio: 1 }, { inicio: 2 }], transiciones: [null, 'flash', 'flash'] };
  assert.deepEqual(eventosSonido(flashes), [{ ancla: 1, tipo: 'golpe' }]);
  assert.deepEqual(eventosSonido({ ...flashes, config: { separacionDing: 0.5 } }).map((e) => e.ancla), [1, 2]);
  // El whip pan siempre pide su latigazo.
  assert.deepEqual(eventosSonido({ planos: [{ inicio: 0 }, { inicio: 1 }], transiciones: [null, 'barrido'] }), [{ ancla: 1, tipo: 'barrido' }]);
});

// ───────────────────────── sound profile and music ─────────────────────────

test('perfilConKit: music levels and effects follow the kit; the default kit leaves the profile as it was', () => {
  const base = perfilDe('cine-director');
  assert.equal(perfilConKit(base, kitPorDefecto()), base);
  assert.equal(idPerfilConKit('cine-director', kitPorDefecto()), 'cine-director');
  const k = resolverKit(kit({ sfx: { efectos: { whoosh: { activo: false }, ding: { vol: 0.1 } } }, musica: { bajoVoz: -25 } }));
  const p = perfilConKit(base, k);
  assert.equal(p.musica.bajoVoz, -25);
  assert.equal(p.efectos.whoosh, undefined);
  assert.equal(p.efectos.ding.vol, 0.1);
  assert.equal(p.efectos.golpe.vol, 0.55);
  assert.deepEqual(Object.keys(perfilConKit(base, resolverKit(kit({ sfx: { activo: false } }))).efectos), []);
  const id = idPerfilConKit('cine-director', k);
  assert.notEqual(id, 'cine-director');
  assert.equal(perfilDe(id).musica.bajoVoz, -25);
  assert.equal(perfilDe('cine-director').musica.bajoVoz, -7);
});

test('musica-auto: busquedas override the queries of the mode', async () => {
  await conTmp(async (dir) => {
    const consultas = [];
    await assert.rejects(elegirMusicaLibre({ researchPath: dir, modo: 'tension', duracion: 10, busquedas: { tension: ['lo-fi chill'] }, buscarMusica: async (q) => { consultas.push(q); return { resultados: [] }; } }), /No encontré música/);
    assert.deepEqual(consultas, ['lo-fi chill']);
    consultas.length = 0;
    await assert.rejects(elegirMusicaLibre({ researchPath: dir, modo: 'pulso', duracion: 10, buscarMusica: async (q) => { consultas.push(q); return { resultados: [] }; } }), /No encontré música/);
    assert.equal(consultas[0], 'upbeat cinematic electronic');
  });
});

// ───────────────────────── style package ─────────────────────────

async function estiloConKit(ws, id, contenidoKit) {
  const dir = join(ws, 'estilos-usuario', id);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify({ schemaVersion: 1, id, nombre: id, motorBase: 'compositor', version: '1.0.0' }));
  if (contenidoKit !== undefined) await fs.writeFile(join(dir, 'kit.json'), typeof contenidoKit === 'string' ? contenidoKit : JSON.stringify(contenidoKit));
}

test('leerEstiloUsuario returns the kit; without kit.json it is null (today\'s behaviour)', async () => {
  await conTmp(async (ws) => {
    await estiloConKit(ws, 'con-kit', kit({ color: { preset: 'natural' } }));
    await estiloConKit(ws, 'sin-kit');
    const e = await leerEstiloUsuario(ws, 'con-kit');
    assert.equal(e.kit.herramientas.color.preset, 'natural');
    assert.equal(e.verificacion.checks.find((c) => c.nombre === 'Kit de herramientas').ok, true);
    assert.equal((await leerEstiloUsuario(ws, 'sin-kit')).kit, null);
    assert.deepEqual(resolverKit((await leerEstiloUsuario(ws, 'sin-kit')).kit), kitPorDefecto());
  });
});

test('an invalid kit.json is a verification problem and is ignored at runtime', async () => {
  await conTmp(async (ws) => {
    await estiloConKit(ws, 'kit-roto', kit({ color: { saturacion: 9 }, holograma: {} }));
    await estiloConKit(ws, 'kit-no-json', '{no es json');
    for (const id of ['kit-roto', 'kit-no-json']) {
      const e = await leerEstiloUsuario(ws, id);
      assert.equal(e.kit, null, id);
      assert.equal(e.verificacion.valido, false, id);
      assert.match(e.verificacion.errores.join(' '), /kit\.json/);
    }
    assert.match((await leerEstiloUsuario(ws, 'kit-roto')).verificacion.errores.join(' '), /saturacion: 9 fuera de rango/);
  });
});

test('a style kit.json can use a preset from the workspace library', async () => {
  await conTmp(async (ws) => {
    await guardarPresetUsuario(ws, 'color', { id: 'mi-color', nombre: 'Mi color', valores: { saturacion: 1.2 } });
    await estiloConKit(ws, 'con-preset', kit({ color: { preset: 'mi-color' } }));
    const e = await leerEstiloUsuario(ws, 'con-preset');
    assert.doesNotMatch(e.verificacion.errores.join(' '), /kit\.json/);
    assert.equal(e.kit.herramientas.color.preset, 'mi-color');
    assert.equal(resolverKit(e.kit, { presets: await presetsDeWorkspace(ws) }).color.saturacion, 1.2);
  });
});

test('the cine-director example kit is valid and resolves to today\'s behaviour', async () => {
  const ejemplo = JSON.parse(await fs.readFile(new URL('../resources/motor/kit/ejemplos/cine-director.kit.json', import.meta.url), 'utf8'));
  assert.equal(validarKit(ejemplo).valido, true, validarKit(ejemplo).problemas.join(' '));
  // The Cine subtitles preset is the only difference from the defaults: it opts into the adaptive treatments.
  assert.deepEqual(resolverKit(ejemplo), { ...kitPorDefecto(), subtitulos: { ...kitPorDefecto().subtitulos, estiloCine: true } });
  assert.equal(kitPorDefecto().subtitulos.estiloCine, false, 'a style without the preset keeps the standard behaviour');
});
