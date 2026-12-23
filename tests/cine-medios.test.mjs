// The cinema style picks a medium per shot (camera or digital scene), justifies filming a screen and avoids stock shots.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ESTILO = fileURLToPath(new URL('../estilos/cine-director/', import.meta.url));
const check = (nombre, dir) => {
  const r = spawnSync(process.execPath, [join(ESTILO, 'checks', `${nombre}.mjs`), dir], { encoding: 'utf8' });
  return { codigo: r.status, salida: `${r.stdout}${r.stderr}` };
};
const conProyecto = (ejemplo, cambios, fn) => {
  const raiz = mkdtempSync(join(tmpdir(), 'cine-medios-'));
  const dir = join(raiz, 'proj_b');
  try {
    cpSync(join(ESTILO, 'ejemplo', ejemplo), dir, { recursive: true });
    for (const [archivo, pares] of Object.entries(cambios)) {
      let texto = readFileSync(join(dir, archivo), 'utf8');
      for (const [de, a] of pares) { assert.ok(texto.includes(de), `«${de}» is in ${archivo}`); texto = texto.replace(de, a); }
      writeFileSync(join(dir, archivo), texto);
    }
    return fn(dir, raiz);
  } finally { rmSync(raiz, { recursive: true, force: true }); }
};
const fallaGuion = (ejemplo, pares, patron) => conProyecto(ejemplo, { 'guion.md': pares }, (dir) => {
  const r = check('guion', dir);
  assert.equal(r.codigo, 1, r.salida);
  assert.match(r.salida, patron);
});

test('the package is valid for the studio, with the medium guide in its stages and the mix selector', async () => {
  const { leerEstiloUsuario } = await import('../resources/motor/estilos-paquete.mjs');
  const ws = mkdtempSync(join(tmpdir(), 'cine-paquete-'));
  try {
    cpSync(ESTILO, join(ws, 'estilos-usuario', 'cine-director'), { recursive: true });
    const estilo = await leerEstiloUsuario(ws, 'cine-director');
    assert.deepEqual(estilo.verificacion?.errores || [], [], JSON.stringify(estilo.verificacion));
    const archivos = estilo.manifest.etapas.flatMap((e) => e.secciones.map((s) => s.archivo));
    assert.ok(archivos.includes('skills/camara-o-digital.md'));
    assert.ok(estilo.interfaz.camposPropios.some((c) => c.id === 'mezcla'));
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

for (const ejemplo of ['tension-renuncia', 'pulso-un-ano-de-pan'])
  test(`the approved example ${ejemplo} passes every document check`, () => {
    for (const nombre of ['tratamiento', 'color', 'guion', 'tomas']) {
      const r = check(nombre, join(ESTILO, 'ejemplo', ejemplo));
      assert.equal(r.codigo, 0, `${nombre}: ${r.salida}`);
    }
  });

test('filming a screen needs a reason of the closed list; a file that exists goes digital', () => {
  fallaGuion('tension-renuncia', [['medio: mano — ', '']], /Plano 2: .*digital.*medio:/s);
  fallaGuion('tension-renuncia', [['medio: mano — ', 'medio: queda bonito — ']], /Plano 2: .*mano.*reacción/s);
});

test('a digital shot says its moments and files, and does not carry camera fields it cannot use', () => {
  fallaGuion('pulso-un-ano-de-pan', [['momentos: frase + comparar; ', '']], /Plano 1: .*momentos:/s);
  fallaGuion('pulso-un-ano-de-pan', [['momentos: frase + comparar', 'momentos: tarjeta']], /Plano 1: .*tarjeta/s);
  fallaGuion('pulso-un-ano-de-pan', [['archivos: fuentes/pan-enero.jpg, fuentes/pan-diciembre.jpg; ', '']], /Plano 1: .*archivos:/s);
  fallaGuion('pulso-un-ano-de-pan', [['«Este pan lo hice yo. Y este también.» | off | —', '«Este pan lo hice yo. Y este también.» | off | «UN AÑO» · aire superior']], /Plano 1: .*dentro de la escena/s);
});

test('a scene without anything real still fails', () => {
  fallaGuion('pulso-un-ano-de-pan', [
    ['| 1 | E1 | 0 | 3,6 | tensión | digital | — | — | — | — | — | fría |', '| 1 | E1 | 0 | 3,6 | tensión | generado-ia | plano medio | normal | fijo | 26 mm | dura lateral | fría | 3/5; composición: capas — x;'],
    ['tensión | rodaje-objeto | inserto', 'tensión | generado-ia | inserto']
  ], /Escena E1: .*(filmado|digital)/s);
});

test('stock actions, one single place and repeated framings are rejected', () => {
  fallaGuion('pulso-un-ano-de-pan', [['la masa se desborda del cuenco y gotea por el borde', 'las manos teclean en el teclado'], ['desmiga el pan fallido y diez palomas le rodean los zapatos', 'teclea otra vez sobre el teclado']], /teclado.*(Planos 4, 5)/s);
  fallaGuion('pulso-un-ano-de-pan', [['lugar: dentro del horno', 'lugar: mesa de la cocina'], ['lugar: banco de la plaza', 'lugar: mesa de la cocina'], ['lugar: suelo de la cocina', 'lugar: mesa de la cocina'], ['lugar: calle', 'lugar: mesa de la cocina'], ['lugar: ventana de la vecina', 'lugar: mesa de la cocina']], /lugar/);
  fallaGuion('pulso-un-ano-de-pan', [['lugar: calle; ', '']], /Plano 10: .*lugar:/s);
  fallaGuion('pulso-un-ano-de-pan', [['solo aquí: tumbado, pega', 'tumbado, pega']], /Plano 8: .*solo aquí:/s);
});

test('the opening is declared, matches its source and warns when it repeats the last project', () => {
  fallaGuion('pulso-un-ano-de-pan', [['apertura: archivo real; ', '']], /apertura:/);
  fallaGuion('pulso-un-ano-de-pan', [['apertura: archivo real', 'apertura: imagen imposible']], /imagen imposible.*recorte\+fondo/s);
  conProyecto('pulso-un-ano-de-pan', {}, (dir, raiz) => {
    const otro = join(raiz, 'proj_a');
    mkdirSync(otro);
    cpSync(join(dir, 'guion.md'), join(otro, 'guion.md'));
    utimesSync(join(otro, 'guion.md'), new Date(), new Date());
    const r = check('guion', dir);
    assert.equal(r.codigo, 0, r.salida);
    assert.match(r.salida, /aviso: .*archivo real.*proj_a/);
  });
});

test('the creator can ask for more camera or more digital', () => {
  conProyecto('pulso-un-ano-de-pan', {}, (dir) => {
    writeFileSync(join(dir, 'ajustes-estilo.json'), JSON.stringify({ mezcla: 'mas-digital' }));
    assert.match(check('guion', dir).salida, /Más digital.*35 %/s);
    writeFileSync(join(dir, 'ajustes-estilo.json'), JSON.stringify({ mezcla: 'mas-camara' }));
    assert.equal(check('guion', dir).codigo, 0);
  });
});

test('digital shots need no take, but do need their clip in the material index', () => {
  conProyecto('pulso-un-ano-de-pan', {}, (dir) => {
    mkdirSync(join(dir, 'material'));
    const filas = [2, 3, 4, 5, 7, 8, 9, 10, 11].map((n) => { const a = `T${String(n).padStart(2, '0')}_a.mov`; writeFileSync(join(dir, 'material', a), ''); return `| ${a} | rodaje | T${String(n).padStart(2, '0')} | ${n} | |`; });
    const indice = (extra) => writeFileSync(join(dir, 'material', 'indice.md'), `| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n${[...filas, ...extra].join('\n')}\n`);
    indice([]);
    assert.match(check('material', dir).salida, /El plano 1 \(digital\).*crear_escena_digital/s);
    for (const n of ['01', '06']) writeFileSync(join(dir, 'material', `GR${n}.mp4`), '');
    indice(['| GR01.mp4 | digital | GR01 | 1 | |', '| GR06.mp4 | digital | GR06 | 6 | |']);
    const r = check('material', dir);
    assert.equal(r.codigo, 0, r.salida);
  });
});

test('a scene that cannot be filmed may be fully generated when it says why; without the reason it still fails', () => {
  const generada = (motivo) => [
    ['| 1 | E1 | 0 | 3,6 | tensión | digital | — | — | — | — | — | fría |', `| 1 | E1 | 0 | 3,6 | tensión | generado-ia | plano medio | normal | fijo | 26 mm | dura lateral | fría | ${motivo}hecho: el horno se traga la calle; 3/5; composición: capas — x;`],
    ['tensión | rodaje-objeto | inserto', 'tensión | generado-ia | inserto']
  ];
  const salida = (pares) => conProyecto('pulso-un-ano-de-pan', { 'guion.md': pares }, (dir) => check('guion', dir).salida);
  assert.match(salida(generada('')), /Escena E1: no tiene nada de verdad.*imposible:/s);
  assert.doesNotMatch(salida(generada('imposible: un horno del tamaño de la calle no existe; ')), /Escena E1:/);
});

test('the creator decides whether AI video is used, only for the impossible, or also to retouch takes', () => {
  conProyecto('tension-renuncia', {}, (dir) => {
    const con = (omni) => { writeFileSync(join(dir, 'ajustes-estilo.json'), JSON.stringify({ omni })); return check('guion', dir); };
    assert.equal(con('imposibles').codigo, 0);
    const no = con('no');
    assert.equal(no.codigo, 1);
    assert.match(no.salida, /Video con IA.*Plano.* 6/s);
  });
  conProyecto('tension-renuncia', { 'guion.md': [['solo aquí: traga saliva', 'retoque: quitar el cable de la pared; solo aquí: traga saliva']] }, (dir) => {
    assert.equal(check('guion', dir).codigo, 0);
    writeFileSync(join(dir, 'ajustes-estilo.json'), JSON.stringify({ omni: 'imposibles' }));
    assert.match(check('guion', dir).salida, /retoque.*Plano.* 3/s);
  });
  const campo = JSON.parse(readFileSync(join(ESTILO, 'interfaz.json'), 'utf8')).camposPropios.find((c) => c.id === 'omni');
  assert.deepEqual(campo.opciones.map((o) => o.valor), ['no', 'imposibles', 'imposibles-y-retoque']);
  assert.equal(campo.defecto, 'imposibles-y-retoque');
});

test('a retouched take keeps its take id in the material index without naming complaints', () => {
  conProyecto('tension-renuncia', {}, (dir) => {
    mkdirSync(join(dir, 'material'));
    for (const a of ['T01_a.mov', 'T01_a_omni.mp4']) writeFileSync(join(dir, 'material', a), '');
    writeFileSync(join(dir, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1 | |\n| T01_a_omni.mp4 | rodaje retocado | T01 | 1 | |\n');
    assert.doesNotMatch(check('material', dir).salida, /nomenclatura/);
    writeFileSync(join(dir, 'material', 'T01_a_2.mov'), '');
    writeFileSync(join(dir, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a_2.mov | rodaje | T01 | 1 | |\n');
    assert.match(check('material', dir).salida, /T01_a_2\.mov» no sigue la nomenclatura/);
  });
});

test('a line that shows something of the creator cannot go over a generated clip: it needs the real file', () => {
  const frase = '«Ocho años aquí.»';
  for (const n of ['«Así salió el primer video»', '«Mi primera página web.»', '«Mira cómo quedó.»'])
    fallaGuion('tension-renuncia', [[frase, n]], /Plano 6: .*archivo real.*digital/s);
  // Declared: nothing was kept, so it may be recreated. A line that shows nothing stays free.
  for (const pares of [[[frase, '«Así era mi oficina.»'], ['imposible: una oficina', 'sin archivo: no quedó ninguna foto; imposible: una oficina']], [[frase, '«Aquí empezó todo.»']]])
    conProyecto('tension-renuncia', { 'guion.md': pares }, (dir) => assert.equal(check('guion', dir).codigo, 0, check('guion', dir).salida));
});

test('the sentence that shows it keeps its real file across the cut', () => {
  const texto = readFileSync(join(ESTILO, 'ejemplo', 'tension-renuncia', 'guion.md'), 'utf8');
  const filas = texto.split('\n').filter((l) => /^\| \d/.test(l));
  const previa = filas[4].split('|').at(-4).trim();
  fallaGuion('tension-renuncia', [[previa, '«Así salió el primer video'], ['«Ocho años aquí.»', 'de mi propia herramienta.»']], /Plano 6: .*archivo real/s);
  fallaGuion('tension-renuncia', [[previa, '«Así salió el último: tres atajos,»'], ['«Ocho años aquí.»', '«ordenado y con movimiento.»']], /Plano 6: .*archivo real/s);
});

test('every style that uses Google Flow is told to show the real thing the voice names', async () => {
  const { bloqueOmni } = await import('../resources/motor/omni/uso.mjs');
  for (const modo of ['imposibles', 'imposibles-y-retoque', 'libre']) assert.match(bloqueOmni(modo), /«así salió mi primer video»/);
});
