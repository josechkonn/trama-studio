// Comprobación de visibilidad real de los subtítulos Cine (S10): el comprobador mide píxeles renderizados contra la
// silueta esperada del ASS de lectura, no el texto del ASS. Los casos sintéticos reproducen lo que el usuario reportó:
// una línea tapada por una caja opaca, una palabra grande que entra encima de otra línea y una línea de bajo contraste;
// además confirman que una base centrada legible y un recorte transparente (la tinta principal sobrevive) pasan sin
// falsos avisos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import os, { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GUION = join(RAIZ, 'resources/skills/cine-director/scripts/comprobar-subtitulos.mjs');
const FUENTES = join(RAIZ, 'resources/motor/montaje-material/fuentes');

// FFmpeg del sistema puede venir sin libass (Homebrew deja fuera `ass`); se busca uno que sí lo traiga.
const CANDIDATOS = [
  process.env.TRAMA_FFMPEG_BIN,
  join(homedir(), 'Library/Application Support/TRAMA Studio/bin/ffmpeg'),
  join(homedir(), '.local/bin/ffmpeg'),
  '/opt/homebrew/bin/ffmpeg',
  '/usr/local/bin/ffmpeg',
  '/usr/bin/ffmpeg',
  'ffmpeg'
].filter(Boolean);

async function ffmpegConLibass() {
  for (const bin of CANDIDATOS) {
    try {
      const { stdout, stderr } = await exec(bin, ['-hide_banner', '-h', 'filter=ass']);
      if (/Filter ass/.test(`${stdout}${stderr}`)) return bin;
    } catch {}
  }
  return null;
}

const FF = await ffmpegConLibass();
const sinLibass = FF ? false : 'no hay un FFmpeg con libass (filtro `ass`) en este equipo';

// Quoted for the filter graph, ':' escaped for the option parser: what FFmpeg needs for Windows paths.
const escapar = (ruta) => `'${ruta.replace(/\\/g, '/').replace(/:/g, '\\:')}'`;

const tiempo = (s) => {
  const cs = Math.round(s * 100);
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), seg = Math.floor((cs % 6000) / 100), cc = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(seg).padStart(2, '0')}.${String(cc).padStart(2, '0')}`;
};

function documento(eventos, { ancho = 960, alto = 540, color = '&H00FFFFFF', fuente = 'Poppins SemiBold', tam = 54 } = {}) {
  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${ancho}`, `PlayResY: ${alto}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Base,${fuente},${tam},${color},${color},&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1`, '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...eventos.map((e) => `Dialogue: 0,${tiempo(e.desde)},${tiempo(e.hasta)},Base,,0,0,0,,{\\an5\\pos(${e.x ?? 480},${e.y ?? 430})${e.tam ? `\\fs${e.tam}` : ''}${e.extra || ''}}${e.texto}`),
    ''
  ].join('\n');
}

const LINEAS = [
  { desde: 0.6, hasta: 2.2, texto: 'Quería crear sin' },
  { desde: 2.6, hasta: 4.4, texto: 'editarlo' },
  { desde: 4.8, hasta: 6.0, texto: 'nada igual' }
];

/** Un render sintético: fondo plano + las capas ASS que se le pidan, como el montaje real. */
async function renderVideo(dir, salida, capas, { fondo = '0x101820', duracion = 6, extra = [] } = {}) {
  const filtros = [...capas.map((c) => `ass=filename=${c}:fontsdir=${escapar(FUENTES)}`), ...extra];
  await exec(FF, [
    '-v', 'error', '-y', '-f', 'lavfi', '-i', `color=${fondo}:s=960x540:r=25:d=${duracion}`,
    '-vf', filtros.join(','), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', salida
  ], { cwd: dir });
}

/** El comprobador es un CLI: se mide por su salida pública (JSON en stdout y código de salida). */
async function comprobar(args, cwd) {
  try {
    const { stdout, stderr } = await exec(process.execPath, [GUION, ...args], { cwd, maxBuffer: 8 * 1024 * 1024 });
    return { codigo: 0, stdout, stderr };
  } catch (error) {
    return { codigo: error.code ?? 1, stdout: error.stdout ?? '', stderr: error.stderr ?? '' };
  }
}

async function enTemporal(nombre, preparar) {
  const dir = await fs.mkdtemp(join(os.tmpdir(), `${nombre}-`));
  try {
    return await preparar(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test('el comprobador documenta su uso y sus códigos de salida', async () => {
  const { codigo, stdout } = await comprobar(['--ayuda'], RAIZ);
  assert.equal(codigo, 0);
  for (const pieza of ['comprobar-subtitulos.mjs', 'video', '--ass', '--fonts-dir', '--ffmpeg', '--muestras', 'Códigos de salida']) {
    assert.ok(stdout.includes(pieza), `la ayuda nombra ${pieza}`);
  }
});

test('sin video, con una opción desconocida o con un video que no existe no se comprueba nada (código 2)', async () => {
  const vacio = await comprobar([], RAIZ);
  assert.equal(vacio.codigo, 2);
  assert.match(vacio.stderr, /falta el video/);

  const desconocida = await comprobar(['video.mp4', '--estilo', 'x'], RAIZ);
  assert.equal(desconocida.codigo, 2);
  assert.match(desconocida.stderr, /opción desconocida: --estilo/);

  const fantasma = await comprobar([join(os.tmpdir(), 'no-existe-cine.mp4')], RAIZ);
  assert.equal(fantasma.codigo, 2);
  assert.match(fantasma.stderr, /no existe/);
});

test('una base centrada y legible se mide contra los píxeles del render y pasa', { skip: sinLibass }, async () => {
  await enTemporal('subs-base', async (dir) => {
    await fs.writeFile(join(dir, 'subtitulos-lectura.ass'), documento(LINEAS));
    await renderVideo(dir, 'video.mp4', ['subtitulos-lectura.ass']);
    // Sin --ass ni --fonts-dir: se resuelven solos (lectura junto al video y fuentes del motor).
    const { codigo, stdout, stderr } = await comprobar(['video.mp4', '--ffmpeg', FF], dir);
    assert.equal(stderr, '');
    assert.equal(codigo, 0, stdout);
    const informe = JSON.parse(stdout);
    assert.equal(informe.veredicto, 'ok');
    // El ASS de lectura se resuelve como hermano del video (la ruta puede venir canonicalizada por el sistema).
    assert.equal(basename(informe.ass), 'subtitulos-lectura.ass');
    assert.equal(dirname(informe.ass), dirname(informe.video));
    assert.equal(informe.fuentes, FUENTES);
    assert.equal(informe.ancho, 960);
    assert.equal(informe.alto, 540);
    assert.ok(informe.muestras.length >= 2, `mide varias líneas (${informe.muestras.length})`);
    for (const muestra of informe.muestras) {
      assert.equal(muestra.estado, 'ok');
      assert.ok(muestra.bandas.length >= 1, 'la tinta esperada se agrupa en bandas');
      for (const banda of muestra.bandas) {
        assert.ok(banda.cobertura >= 0.6, `cobertura ${banda.cobertura} en t=${muestra.t}`);
        assert.ok(banda.contraste >= 40, `contraste ${banda.contraste} en t=${muestra.t}`);
      }
    }
    assert.deepEqual(informe.hallazgos, []);
    assert.equal(informe.resumen.hallazgos, 0);
  });
});

test('una línea tapada por una caja opaca se denuncia como tinta insuficiente con sus tiempos', { skip: sinLibass }, async () => {
  await enTemporal('subs-tapada', async (dir) => {
    await fs.writeFile(join(dir, 'subtitulos-lectura.ass'), documento(LINEAS));
    // La caja opaca cae sobre «editarlo» (2.6–4.4 s), como el reporte del usuario.
    await renderVideo(dir, 'video.mp4', ['subtitulos-lectura.ass'], {
      extra: [`drawbox=x=250:y=380:w=460:h=110:color=0x101820@1:t=fill:enable='between(t,2.5,4.5)'`]
    });
    const { codigo, stdout } = await comprobar(['video.mp4', '--ffmpeg', FF], dir);
    assert.equal(codigo, 1, stdout);
    const informe = JSON.parse(stdout);
    assert.equal(informe.veredicto, 'revisar');
    const tapada = informe.hallazgos.find((h) => h.tipo === 'tinta_insuficiente');
    assert.ok(tapada, `hay un hallazgo de tinta insuficiente: ${JSON.stringify(informe.hallazgos)}`);
    assert.ok(tapada.t >= 2.6 && tapada.t <= 4.4, `el instante medido cae en la línea tapada (${tapada.t})`);
    assert.ok(tapada.desde <= tapada.t && tapada.hasta >= tapada.t, 'el rango de tiempo contiene la medida');
    assert.ok(tapada.cobertura < 0.6);
    assert.ok(tapada.banda.y1 > tapada.banda.y0, 'la banda acusa la zona tapada');
    // Las líneas que siguen visibles no se denuncian.
    assert.equal(informe.hallazgos.filter((h) => h.tipo === 'tinta_insuficiente').length, 1);
  });
});

test('una línea de bajo contraste se denuncia como contraste bajo aunque la tinta esté ahí', { skip: sinLibass }, async () => {
  await enTemporal('subs-contraste', async (dir) => {
    // La lectura (blanca) es la verdad esperada; el render pinta el mismo texto en un gris casi igual al fondo.
    await fs.writeFile(join(dir, 'subtitulos-lectura.ass'), documento(LINEAS));
    await fs.writeFile(join(dir, 'debil.ass'), documento(LINEAS, { color: '&H005C5C5C' }));
    await renderVideo(dir, 'video.mp4', ['debil.ass'], { fondo: '0x3A3A3A' });
    const { codigo, stdout } = await comprobar(['video.mp4', '--ffmpeg', FF], dir);
    assert.equal(codigo, 1, stdout);
    const informe = JSON.parse(stdout);
    assert.equal(informe.veredicto, 'revisar');
    const debil = informe.hallazgos.find((h) => h.tipo === 'contraste_bajo');
    assert.ok(debil, `hay un hallazgo de contraste bajo: ${JSON.stringify(informe.hallazgos)}`);
    assert.ok(debil.cobertura >= 0.6, `la tinta existe (cobertura ${debil.cobertura})`);
    assert.ok(debil.contraste < 40);
  });
});

test('un recorte transparente con gráficos detrás no da falsos avisos: la tinta principal sobrevive', { skip: sinLibass }, async () => {
  await enTemporal('subs-recorte', async (dir) => {
    await fs.writeFile(join(dir, 'subtitulos-lectura.ass'), documento(LINEAS));
    // Texto decorativo grande detrás (el que el recorte aparta) con el mismo texto, en gris claro.
    await fs.writeFile(join(dir, 'detras.ass'), documento(
      LINEAS.map((l) => ({ ...l, y: 430, texto: l.texto.toUpperCase() })),
      { color: '&H00A8A8A8', fuente: 'Poppins ExtraBold', tam: 92 }
    ));
    // La tinta principal se pinta encima: el recorte apartó el texto de atrás y el de delante sobrevive.
    await renderVideo(dir, 'video.mp4', ['detras.ass', 'subtitulos-lectura.ass'], { fondo: '0x14141C' });
    const { codigo, stdout } = await comprobar(['video.mp4', '--ffmpeg', FF, '--fonts-dir', FUENTES], dir);
    assert.equal(codigo, 0, stdout);
    const informe = JSON.parse(stdout);
    assert.equal(informe.veredicto, 'ok');
    assert.deepEqual(informe.hallazgos, []);
    // Solo se mide la tinta esperada: los gráficos detrás no entran en la medida ni como texto ni como hallazgo.
    for (const muestra of informe.muestras) {
      assert.ok(muestra.textos.length >= 1, 'cada muestra sabe qué texto debía verse');
      for (const texto of muestra.textos) assert.ok(LINEAS.some((l) => l.texto === texto), `texto medido: ${texto}`);
      for (const banda of muestra.bandas) assert.ok(banda.y1 - banda.y0 < 160, 'solo se miden las filas de la lectura');
    }
  });
});

test('una palabra grande que entra encima de una línea chica se detecta aunque la banda tenga glifos visibles', { skip: sinLibass }, async () => {
  await enTemporal('subs-cruce', async (dir) => {
    // El caso reportado: «editarlo» entra grande y su trazo tapa «Quería crear sin», que sigue en pantalla.
    const cruce = [
      { desde: 0.6, hasta: 2.8, texto: 'Quería crear sin' },
      { desde: 2.0, hasta: 4.2, texto: 'editarlo', tam: 150 }
    ];
    await fs.writeFile(join(dir, 'subtitulos-lectura.ass'), documento(cruce));
    await fs.writeFile(join(dir, 'encima.ass'), documento(cruce.map((e) => (e.tam ? { ...e, extra: '\\bord28\\3c&H000000&' } : e))));
    await renderVideo(dir, 'video.mp4', ['encima.ass'], { duracion: 5 });
    const { codigo, stdout } = await comprobar(['video.mp4', '--ffmpeg', FF], dir);
    assert.equal(codigo, 1, stdout);
    const informe = JSON.parse(stdout);
    const cruceTapado = informe.hallazgos.find((h) => h.tipo === 'tinta_insuficiente' && h.t >= 2.0 && h.t <= 2.8);
    assert.ok(cruceTapado, `denuncia el cruce: ${JSON.stringify(informe.hallazgos.map((h) => [h.tipo, h.t]))}`);
    assert.deepEqual(cruceTapado.textos, ['Quería crear sin', 'editarlo']);
    assert.ok(cruceTapado.cobertura < 0.6, `cobertura de la zona tapada: ${cruceTapado.cobertura}`);
    assert.ok(cruceTapado.desde <= 2.8 && cruceTapado.hasta >= 2.0, 'el rango abarca el cruce');
  });
});

test('sin ASS de lectura junto al video, o con un ASS sin texto, no se inventa un veredicto (código 2)', { skip: sinLibass }, async () => {
  await enTemporal('subs-sin-ass', async (dir) => {
    await fs.writeFile(join(dir, 'otro.ass'), documento(LINEAS));
    await renderVideo(dir, 'video.mp4', ['otro.ass']);
    const sinLectura = await comprobar(['video.mp4', '--ffmpeg', FF], dir);
    assert.equal(sinLectura.codigo, 2);
    assert.match(sinLectura.stderr, /subtitulos-lectura\.ass/);

    await fs.writeFile(join(dir, 'subtitulos-lectura.ass'), documento([]));
    const sinTexto = await comprobar(['video.mp4', '--ffmpeg', FF], dir);
    assert.equal(sinTexto.codigo, 2);
    assert.match(sinTexto.stderr, /no tiene eventos de texto/);
  });
});

test('--muestras acota cuántos instantes se miden en un video largo', { skip: sinLibass }, async () => {
  await enTemporal('subs-muestras', async (dir) => {
    await fs.writeFile(join(dir, 'subtitulos-lectura.ass'), documento(LINEAS));
    await renderVideo(dir, 'video.mp4', ['subtitulos-lectura.ass']);
    const { codigo, stdout } = await comprobar(['video.mp4', '--ffmpeg', FF, '--muestras', '1'], dir);
    assert.equal(codigo, 0, stdout);
    const informe = JSON.parse(stdout);
    assert.equal(informe.muestras.length, 1);
    assert.equal(informe.resumen.muestras, 1);
  });
});
