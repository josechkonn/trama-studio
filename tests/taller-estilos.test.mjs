import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  normalizarIntensidad,
  listarSesionesEstilo,
  crearSesionEstilo,
  leerSesionEstilo,
  guardarSesionEstilo,
  eliminarSesionEstilo,
  promptArquitectoEstilos,
  enmarcarPreguntaEstilo,
  aplicarPropuestaEstilo,
  crearSesionEstiloDesdeAnalisis,
  obtenerReferenciasVideo,
  combinarReferenciasVideo,
  analizarReferenciasConSubagentes
} from '../resources/motor/laboratorio/taller-estilos.mjs';

function conTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'trama-taller-estilos-'));
  return Promise.resolve().then(() => fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('normalizarIntensidad conserva los niveles que el modelo de la cuenta soporta (default medium)', () => {
  for (const nivel of ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']) assert.equal(normalizarIntensidad(nivel), nivel);
  assert.equal(normalizarIntensidad(' XHigh '), 'xhigh');
  assert.equal(normalizarIntensidad('hard'), 'high');
  assert.equal(normalizarIntensidad('otra'), 'medium');
  assert.equal(normalizarIntensidad(undefined), 'medium');
});


test('CRUD de sesiones de taller de estilos bajo <workspace>/laboratorio/estilos-sesiones', async () => {
  await conTmp(async (ws) => {
    const sesion = crearSesionEstilo(ws, 'Estilo Documental Tech');
    assert.ok(sesion.id.startsWith('est_'));
    assert.equal(sesion.titulo, 'Estilo Documental Tech');
    assert.ok(sesion.borrador);

    const lista = listarSesionesEstilo(ws);
    assert.equal(lista.length, 1);
    assert.equal(lista[0].id, sesion.id);

    const leida = leerSesionEstilo(ws, sesion.id);
    assert.equal(leida.id, sesion.id);
    assert.equal(leerSesionEstilo(ws, '../etc/passwd'), null);

    leida.mensajes.push({ id: 'm1', rol: 'usuario', texto: 'Quiero un estilo rápido.' });
    guardarSesionEstilo(ws, leida);
    assert.equal(leerSesionEstilo(ws, sesion.id).mensajes.length, 1);

    assert.equal(eliminarSesionEstilo(ws, sesion.id), true);
    assert.equal(listarSesionesEstilo(ws).length, 0);
  });
});

test('promptArquitectoEstilos incluye borrador actual, motores base y pide JSON estructurado', () => {
  const prompt = promptArquitectoEstilos({
    mensaje: 'Quiero un documental tech con ritmo de 1.2s por plano',
    borrador: {
      manifest: {
        schemaVersion: 1,
        id: 'doc-tech',
        nombre: 'Doc Tech',
        descripcion: 'Documental rápido',
        motorBase: 'explicativo',
        etapas: [{ nombre: 'Guion', listo: 'guion.md', fase: 'guion' }]
      },
      skillMd: '# Doc Tech'
    },
    historial: 'Usuario: hola',
    intensidad: 'high'
  });
  assert.match(prompt, /explicativo/);
  assert.match(prompt, /cartoon-3d/);
  assert.match(prompt, /propuestaEstilo/);
  assert.match(prompt, /sugerir_council/);
  assert.match(prompt, /high/i);
});

test('enmarcarPreguntaEstilo prepara el contexto del borrador para correrCouncil', () => {
  const enmarcada = enmarcarPreguntaEstilo({
    pregunta: '¿Conviene usar voz de IA o voz grabada para este estilo?',
    borrador: { manifest: { nombre: 'Doc Tech', motorBase: 'explicativo', descripcion: 'Rápido' } },
    historial: 'Usuario: Quiero escalar a 5 videos por semana.'
  });
  assert.match(enmarcada, /Doc Tech/);
  assert.match(enmarcada, /explicativo/);
  assert.match(enmarcada, /5 videos por semana/);
});

test('aplicarPropuestaEstilo fusiona la propuesta, valida manifest y calcula verificación nativa', () => {
  const sesion = {
    id: 'est_1',
    borrador: {
      manifest: {
        schemaVersion: 1,
        id: 'estilo-prueba',
        nombre: 'Estilo Prueba',
        descripcion: 'Inicial',
        motorBase: 'flujo',
        etapas: [{ nombre: 'Guion', listo: 'guion.md', fase: 'guion' }]
      },
      skillMd: '---\nname: estilo-prueba\ndescription: Inicial.\n---\n\n## Formato\nVertical y horizontal.'
    }
  };

  const actualizado = aplicarPropuestaEstilo(sesion, {
    nombre: 'Estilo Neón Rápido',
    descripcion: 'Motion graphics de alto contraste y ritmo veloz.',
    motorBase: 'flujo',
    etapas: [
      { nombre: 'Guion', listo: 'guion.md', fase: 'guion' },
      { nombre: 'Video', listo: 'out/video.mp4', fase: 'video' }
    ],
    skillMd: '---\nname: estilo-neon-rapido\ndescription: Motion graphics veloz.\n---\n\n# Estilo Neón Rápido\n\n## Formato\nVertical (9:16) y horizontal (16:9).'
  });

  assert.equal(actualizado.borrador.manifest.nombre, 'Estilo Neón Rápido');
  assert.equal(actualizado.borrador.manifest.etapas.length, 2);
  assert.equal(actualizado.borrador.verificacion.valido, true);
});

test('crearSesionEstiloDesdeAnalisis pre-carga referenciaVideo y promptArquitectoEstilos inyecta VIDEO.md', async () => {
  await conTmp(async (ws) => {
    const sesion = crearSesionEstiloDesdeAnalisis(ws, {
      titulo: 'Estilo desde Referencia Tech',
      videoPath: '/tmp/ref.mp4',
      hash: 'abc123',
      outDir: '/tmp/out/abc123',
      reportHtmlPath: '/tmp/out/abc123/report.html',
      videoMdResumen: '### Ritmo y cortes (video/rhythm.md)\n28 cortes/min.\n\n### Sonido\n128 BPM.'
    });

    assert.equal(sesion.referenciaVideo.hash, 'abc123');
    assert.equal(sesion.referenciaVideo.reportHtmlPath, '/tmp/out/abc123/report.html');
    assert.equal(leerSesionEstilo(ws, sesion.id).referenciaVideo.hash, 'abc123');

    const prompt = promptArquitectoEstilos({
      mensaje: 'Genera el estilo base',
      borrador: sesion.borrador,
      referenciaVideo: sesion.referenciaVideo
    });
    assert.match(prompt, /28 cortes\/min/);
    assert.match(prompt, /128 BPM/);
    assert.match(prompt, /descarta el contenido/i);
  });
});

test('analizarReferenciasConSubagentes ejecuta rea-video en paralelo con un subagente por video cuando hay >1', async () => {
  let enVuelo = 0;
  let maxConcurrencia = 0;
  const eventos = [];

  const resultado = await analizarReferenciasConSubagentes({
    videos: [
      { nombre: 'clip-a.mp4', videoPath: '/tmp/clip-a.mp4' },
      { nombre: 'clip-b.mp4', videoPath: '/tmp/clip-b.mp4' },
      { nombre: 'clip-c.mp4', videoPath: '/tmp/clip-c.mp4' }
    ],
    concurrencia: 3,
    analizarVideo: async ({ videoPath }) => {
      enVuelo += 1;
      maxConcurrencia = Math.max(maxConcurrencia, enVuelo);
      await new Promise((r) => setTimeout(r, 25));
      enVuelo -= 1;
      const slug = videoPath.split('/').pop().replace('.mp4', '');
      return {
        videoPath,
        hash: `hash-${slug}`,
        outDir: `/tmp/out/hash-${slug}`,
        reportHtmlPath: `/tmp/out/hash-${slug}/report.html`,
        desdeCache: false,
        paquete: { capas: { card: `Resumen ${slug}` } }
      };
    },
    sintetizar: (paquete) => paquete.capas.card,
    onProgreso: (ev) => eventos.push(ev)
  });

  assert.equal(resultado.usandoSubagentes, true);
  assert.equal(resultado.exitosos.length, 3);
  assert.equal(resultado.fallidos.length, 0);
  assert.ok(maxConcurrencia >= 2, `esperaba ejecución concurrente, max=${maxConcurrencia}`);
  assert.deepEqual(resultado.exitosos.map((r) => r.nombre), ['clip-a.mp4', 'clip-b.mp4', 'clip-c.mp4']);
  assert.deepEqual(resultado.exitosos.map((r) => r.subagente), ['subagente-rea-1', 'subagente-rea-2', 'subagente-rea-3']);
  assert.ok(eventos.some((e) => e.evento === 'inicio' && e.subagente === 'subagente-rea-2'));
  assert.ok(eventos.some((e) => e.evento === 'listo' && e.subagente === 'subagente-rea-3'));
});

test('analizarReferenciasConSubagentes aísla fallos individuales y deduplica rutas repetidas', async () => {
  const analizados = [];
  const resultado = await analizarReferenciasConSubagentes({
    videos: [
      { nombre: 'ok.mp4', videoPath: '/tmp/ok.mp4' },
      { nombre: 'ok-dup.mp4', videoPath: '/tmp/ok.mp4' },
      { nombre: 'roto.mp4', videoPath: '/tmp/roto.mp4' }
    ],
    analizarVideo: async ({ videoPath }) => {
      analizados.push(videoPath);
      if (videoPath.includes('roto')) throw new Error('codec corrupto');
      return {
        videoPath,
        hash: 'h-ok',
        outDir: '/tmp/out/h-ok',
        reportHtmlPath: '/tmp/out/h-ok/report.html',
        desdeCache: true,
        paquete: { capas: { card: 'Resumen OK' } }
      };
    },
    sintetizar: (paquete) => paquete.capas.card
  });

  assert.deepEqual(analizados, ['/tmp/ok.mp4', '/tmp/roto.mp4']);
  assert.equal(resultado.exitosos.length, 1);
  assert.equal(resultado.fallidos.length, 1);
  assert.equal(resultado.fallidos[0].nombre, 'roto.mp4');
  assert.match(resultado.fallidos[0].error, /codec corrupto/);
});

test('obtenerReferenciasVideo, combinarReferenciasVideo y promptArquitectoEstilos soportan múltiples referencias', () => {
  const legacy = obtenerReferenciasVideo({ referenciaVideo: { hash: 'h1', videoMdResumen: 'R1' } });
  assert.equal(legacy.length, 1);

  const combinadas = combinarReferenciasVideo(
    [{ hash: 'h1', nombre: 'v1.mp4', videoMdResumen: 'Ritmo 20 cortes/min' }],
    [
      { hash: 'h1', nombre: 'v1.mp4', videoMdResumen: 'Ritmo 20 cortes/min' },
      { hash: 'h2', nombre: 'v2.mp4', videoMdResumen: 'Tipografía amarilla bold' },
      { hash: 'h3', nombre: 'v3.mp4', videoMdResumen: 'Música synth 124 BPM' }
    ]
  );
  assert.equal(combinadas.length, 3);

  const prompt = promptArquitectoEstilos({
    mensaje: 'Combina el ritmo del primero con la tipografía del segundo',
    borrador: { manifest: { id: 'mix', nombre: 'Mix', motorBase: 'flujo' }, skillMd: '# Mix' },
    referenciasVideo: combinadas
  });
  assert.match(prompt, /3 videos de referencia/i);
  assert.match(prompt, /v1\.mp4/);
  assert.match(prompt, /v2\.mp4/);
  assert.match(prompt, /v3\.mp4/);
  assert.match(prompt, /Tipografía amarilla bold/);
  assert.match(prompt, /124 BPM/);
});

const borradorBase = () => ({
  manifest: {
    schemaVersion: 1, id: 'cine-noir', nombre: 'Cine Noir', descripcion: 'Cinematográfico.', motorBase: 'flujo',
    etapas: [{ nombre: 'Guion', listo: 'guion.md', fase: 'guion' }]
  },
  skillMd: '---\nname: cine-noir\ndescription: Cine.\n---\n\n## Formato\nVertical y horizontal.',
  archivosExtra: [{ ruta: 'skills/viejo.md', datos: 'viejo' }]
});

test('aplicarPropuestaEstilo escribe, actualiza y elimina archivos del paquete y descarta rutas inseguras', () => {
  const sesion = aplicarPropuestaEstilo({ id: 'est_x', borrador: borradorBase() }, {
    etapas: [{ nombre: 'Guion', listo: 'guion.md', fase: 'guion', secciones: [{ nombre: 'Color', tipo: 'reglas', archivo: 'skills/color.md' }] }],
    archivos: [
      { ruta: 'skills/color.md', contenido: '# Color\n- Teal & orange' },
      { ruta: 'skills/composicion.md', contenido: '# Composición' },
      { ruta: '../escape.md', contenido: 'no' },
      { ruta: 'SKILL.md', contenido: 'no' }
    ],
    eliminarArchivos: ['skills/viejo.md']
  });
  const rutas = sesion.borrador.archivosExtra.map((a) => a.ruta).sort();
  assert.deepEqual(rutas, ['skills/color.md', 'skills/composicion.md']);
  assert.deepEqual(sesion.borrador.eliminados, ['skills/viejo.md']);
  assert.equal(sesion.borrador.manifest.etapas[0].secciones[0].archivo, 'skills/color.md');
  assert.equal(sesion.borrador.verificacion.valido, true, sesion.borrador.verificacion.errores.join(' '));
});

test('promptArquitectoEstilos exige estructura distribuida, muestra archivos del paquete y decisiones del council', () => {
  const p = promptArquitectoEstilos({
    mensaje: 'Quiero un estilo cinematográfico',
    borrador: borradorBase(),
    decisionesCouncil: ['Usar voz grabada por el creador']
  });
  assert.match(p, /skills\/viejo\.md/);
  assert.match(p, /"archivos"/);
  assert.match(p, /"secciones"/);
  assert.match(p, /eliminarArchivos/);
  assert.match(p, /Usar voz grabada por el creador/);
});

test('promptArquitectoEstilos obliga a usar la evidencia rea-video y nombra dónde quedó guardada', () => {
  const p = promptArquitectoEstilos({
    mensaje: 'Genera el estilo',
    borrador: borradorBase(),
    referenciasVideo: [{ nombre: 'ref.mp4', hash: 'abc', videoMdResumen: 'Cortes cada 0.8s' }]
  });
  assert.match(p, /Cortes cada 0\.8s/);
  assert.match(p, /referencias\//);
});

test('adjuntarReferenciasAlBorrador guarda las capas de rea-video dentro del paquete como evidencia', async () => {
  const { adjuntarReferenciasAlBorrador } = await import('../resources/motor/laboratorio/taller-estilos.mjs');
  const sesion = {
    id: 'est_r',
    borrador: borradorBase(),
    referenciasVideo: [{ nombre: 'Mi Ref.mp4', hash: 'h1', outDir: '/x/h1' }]
  };
  const leerCapas = (outDir) => ({ capas: { card: `card ${outDir}`, rhythm: 'cortes 0.8s', look: '', content: 'tema privado' } });
  const res = adjuntarReferenciasAlBorrador(sesion, leerCapas);
  const rutas = res.borrador.archivosExtra.map((a) => a.ruta);
  assert.ok(rutas.includes('referencias/mi-ref/VIDEO.md'));
  assert.ok(rutas.includes('referencias/mi-ref/ritmo.md'));
  assert.equal(rutas.some((r) => r.includes('look') || r.includes('contenido')), false);
  // the prompt lists the evidence paths without duplicating their content
  const p = promptArquitectoEstilos({ mensaje: 'x', borrador: res.borrador });
  assert.match(p, /referencias\/mi-ref\/ritmo\.md/);
  assert.doesNotMatch(p, /cortes 0\.8s/);
});

test('el borrador vive en una carpeta: materializar y releer conserva código, binarios y estructura libre', async () => {
  const { materializarBorrador, leerBorradorDesdeCarpeta, carpetaBorradorEstilo } = await import('../resources/motor/laboratorio/taller-estilos.mjs');
  const { writeFileSync, mkdirSync, existsSync } = await import('node:fs');
  await conTmp(async (ws) => {
    const sesion = { id: 'est_carpeta1', borrador: { ...borradorBase(), eliminados: [] } };
    const dir = materializarBorrador(ws, sesion);
    assert.equal(dir, carpetaBorradorEstilo(ws, 'est_carpeta1'));
    assert.ok(existsSync(join(dir, 'skills', 'viejo.md')));
    assert.deepEqual(sesion.borrador.archivosExtra, []);
    // the agent creates whatever structure it wants, including code and binaries
    mkdirSync(join(dir, 'ejemplos', 'escenas'), { recursive: true });
    writeFileSync(join(dir, 'ejemplos', 'escenas', 'apertura.tsx'), 'export const A = 1;');
    mkdirSync(join(dir, 'checks'), { recursive: true });
    writeFileSync(join(dir, 'checks', 'comprobar-color.mjs'), 'process.exit(0)');
    writeFileSync(join(dir, 'paleta.bin'), Buffer.from([0, 255, 1]));
    const leido = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    assert.ok(leido.archivos.includes('ejemplos/escenas/apertura.tsx'));
    assert.ok(leido.archivos.includes('paleta.bin'));
    assert.equal(leido.verificacion.containsCode, true);
    assert.equal(leido.manifest.id, 'cine-noir');
  });
});

test('promptArquitectoEstilos con carpeta pide construir en disco, sin límites, con las nativas solo como vara de nivel', () => {
  const p = promptArquitectoEstilos({
    mensaje: 'Cinematográfico',
    borrador: { ...borradorBase(), archivos: ['manifest.json', 'SKILL.md', 'skills/color.md'] },
    carpeta: '/ws/paquete',
    catalogoNativo: '- video-flujo: 12 .md, ejemplos/ (31)'
  });
  assert.match(p, /\/ws\/paquete/);
  assert.match(p, /skills\/color\.md/);
  assert.match(p, /video-flujo: 12 \.md/);
  assert.match(p, /no las copies/i);
  assert.match(p, /código/);
});

test('promptArquitectoEstilos incluye la regla INTERFAZ DEL ESTUDIO con el catálogo y, en modo constructor, el script interfaz.mjs', async () => {
  const { resumenCatalogoParaIA } = await import('../resources/motor/interfaz/capacidades.mjs');
  const base = { mensaje: 'Solo edición', borrador: borradorBase() };
  const declarativo = promptArquitectoEstilos(base);
  assert.match(declarativo, /INTERFAZ DEL ESTUDIO/);
  assert.ok(declarativo.includes(resumenCatalogoParaIA()));
  assert.match(declarativo, /interfaz\.json/);
  const constructor = promptArquitectoEstilos({ ...base, carpeta: '/ws/paquete', motorDir: '/app/motor' });
  assert.match(constructor, /scripts\/interfaz\.mjs/);
  assert.match(constructor, /node scripts\/interfaz\.mjs/);
  assert.match(constructor, /[\\/]app[\\/]motor[\\/]interfaz[\\/]validar-cli\.mjs/);
});

test('aplicarPropuestaEstilo acepta interfaz.json entre los archivos y lo verifica', () => {
  const ok = aplicarPropuestaEstilo({ id: 'est_i1', borrador: borradorBase() }, {
    motorBase: 'video-propio',
    archivos: [{ ruta: 'interfaz.json', contenido: JSON.stringify({ etapas: { idea: false, guion: false } }) }]
  });
  assert.ok(ok.borrador.archivosExtra.some((a) => a.ruta === 'interfaz.json'));
  assert.equal(ok.borrador.capacidades.etapas.idea, false);
  const mal = aplicarPropuestaEstilo({ id: 'est_i2', borrador: borradorBase() }, {
    archivos: [{ ruta: 'interfaz.json', contenido: JSON.stringify({ formatos: [] }) }]
  });
  assert.equal(mal.borrador.verificacion.valido, false);
  assert.ok(mal.borrador.verificacion.checks.some((c) => c.nombre === 'Interfaz del estudio' && !c.ok));
});

test('un interfaz.json en la carpeta del borrador sobrevive materializar → releer y expone capacidades; uno inválido invalida la verificación', async () => {
  const { materializarBorrador, leerBorradorDesdeCarpeta } = await import('../resources/motor/laboratorio/taller-estilos.mjs');
  const { writeFileSync } = await import('node:fs');
  await conTmp(async (ws) => {
    const sesion = { id: 'est_interfaz1', borrador: { ...borradorBase(), eliminados: [] } };
    const dir = materializarBorrador(ws, sesion);
    const sinInterfaz = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    assert.equal(sinInterfaz.capacidades.etapas.idea, true);
    writeFileSync(join(dir, 'interfaz.json'), JSON.stringify({ etapas: { idea: false, guion: false }, voz: { modos: ['custom-upload'], requerida: 'obligatoria' } }));
    const leido = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    assert.equal(leido.capacidades.etapas.guion, false);
    assert.deepEqual(leido.capacidades.voz.modos, ['custom-upload']);
    const sobrevive = leerBorradorDesdeCarpeta(materializarBorrador(ws, { id: 'est_interfaz1', borrador: leido }), leido);
    assert.equal(sobrevive.capacidades.voz.requerida, 'obligatoria');
    writeFileSync(join(dir, 'interfaz.json'), JSON.stringify({ formatos: [] }));
    const invalido = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    assert.equal(invalido.verificacion.valido, false);
    assert.ok(invalido.verificacion.errores.some((e) => /interfaz\.json/.test(e)));
    writeFileSync(join(dir, 'interfaz.json'), '{no es json');
    const roto = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    assert.equal(roto.verificacion.valido, false);
    assert.equal(roto.capacidades.etapas.idea, true);
  });
});

test('promptArquitectoEstilos incluye la regla PLANIFICACIÓN DE ESCENAS Y TOMAS y, en modo constructor, planificacion.json', () => {
  const base = { mensaje: 'Estilo noir', borrador: borradorBase() };
  const declarativo = promptArquitectoEstilos(base);
  assert.match(declarativo, /PLANIFICACIÓN DE ESCENAS Y TOMAS/);
  assert.match(declarativo, /planificacion\.json/);
  assert.match(declarativo, /variante-plan/);
  const constructor = promptArquitectoEstilos({ ...base, carpeta: '/ws/paquete', motorDir: '/app/motor' });
  assert.match(constructor, /escribe `planificacion\.json`/);
});

test('el borrador inicial trae un planificacion.json válido con los valores por defecto', async () => {
  const { PLANIFICACION_POR_DEFECTO } = await import('../resources/motor/plan-escenas/esquema.mjs');
  await conTmp((ws) => {
    const sesion = crearSesionEstilo(ws, 'Planificado');
    const extra = sesion.borrador.archivosExtra.find((a) => a.ruta === 'planificacion.json');
    assert.ok(extra);
    assert.deepEqual(JSON.parse(extra.datos), PLANIFICACION_POR_DEFECTO);
    assert.equal(sesion.borrador.verificacion.checks.find((c) => c.nombre === 'Planificación de escenas').ok, true);
    assert.deepEqual(sesion.borrador.planificacion, PLANIFICACION_POR_DEFECTO);
  });
});

test('planificacion.json en la carpeta del borrador: reglas inexistentes invalidan; con el archivo presente es válido y se devuelve', async () => {
  const { materializarBorrador, leerBorradorDesdeCarpeta } = await import('../resources/motor/laboratorio/taller-estilos.mjs');
  const { writeFileSync, mkdirSync } = await import('node:fs');
  await conTmp((ws) => {
    const sesion = { id: 'est_plan1', borrador: { ...borradorBase(), eliminados: [] } };
    const dir = materializarBorrador(ws, sesion);
    writeFileSync(join(dir, 'planificacion.json'), JSON.stringify({ reglas: ['skills/luz.md'] }));
    const falta = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    assert.equal(falta.verificacion.valido, false);
    assert.ok(falta.verificacion.errores.some((e) => /skills\/luz\.md/.test(e)));
    assert.equal(falta.planificacion, null);
    mkdirSync(join(dir, 'skills'), { recursive: true });
    writeFileSync(join(dir, 'skills', 'luz.md'), 'Luz dura lateral.');
    writeFileSync(join(dir, 'interfaz.json'), '{}');
    const ok = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    assert.equal(ok.verificacion.valido, true);
    assert.deepEqual(ok.planificacion.reglas, ['skills/luz.md']);
  });
});

test('un borrador nuevo no se puede publicar hasta que declare su interfaz y sus reglas de planificación', async () => {
  const { materializarBorrador, leerBorradorDesdeCarpeta } = await import('../resources/motor/laboratorio/taller-estilos.mjs');
  await conTmp((ws) => {
    const sesion = crearSesionEstilo(ws, 'Estilo nuevo');
    const inicial = sesion.borrador.verificacion;
    assert.equal(inicial.valido, false);
    assert.ok(inicial.errores.some((e) => /Falta interfaz\.json/.test(e)));
    assert.ok(inicial.errores.some((e) => /reglas propias/.test(e)));
    const dir = materializarBorrador(ws, sesion);
    const releido = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    assert.equal(releido.verificacion.valido, false);
    assert.ok(releido.verificacion.errores.some((e) => /reglas propias/.test(e)));
  });
});

test('el prompt del arquitecto avisa de lo obligatorio para publicar', async () => {
  const { promptArquitectoEstilos } = await import('../resources/motor/laboratorio/taller-estilos.mjs');
  const prompt = promptArquitectoEstilos({ mensaje: 'Haz un estilo', borrador: { manifest: { id: 'x', nombre: 'X', motorBase: 'flujo', etapas: [] }, skillMd: '', archivos: [] } });
  assert.match(prompt, /OBLIGATORIO PARA PUBLICAR/);
  assert.match(prompt, /interfaz\.json/);
  assert.match(prompt, /reglas/);
});

test('el arquitecto de estilos exige que todo estilo nuevo defina qué pide al creador y cómo verifica sus etapas', async () => {
  const { promptArquitectoEstilos } = await import('../resources/motor/laboratorio/taller-estilos.mjs');
  const p = promptArquitectoEstilos({ mensaje: 'hazme un estilo', borrador: { skillMd: '', archivos: [] } });
  assert.match(p, /ENTRADAS DEL CREADOR Y VERIFICACIÓN/);
  assert.match(p, /testimonio/i);
  assert.match(p, /abre el archivo/i);
  assert.match(p, /quién define el guion/i);
  assert.match(p, /selectores bajo el chat/i);
  assert.match(p, /PANELES DEL PROCESO/);
  assert.match(p, /paneles\.tomas/);
  assert.match(p, /paneles\.mesa/);
  assert.match(p, /paneles\.archivos/);
  assert.match(p, /paneles\.referencias/);
  assert.match(p, /referencias\/objetos\.json/);
  assert.match(p, /marco dentro del marco/);
  assert.match(p, /registrar_ilustracion/);
});

test('promptArquitectoEstilos makes the architect decide how the creator\'s own voice recording is edited', () => {
  const prompt = promptArquitectoEstilos({ mensaje: 'Un estilo con mi propia voz', borrador: { manifest: {}, skillMd: '' } });
  assert.match(prompt, /voz\.edicionGrabacion/);
  assert.match(prompt, /editar-y-alinear/);
});

test('the style architect makes recorded-material styles fit the app montage and the green-screen rule', async () => {
  const { promptArquitectoEstilos } = await import('../resources/motor/laboratorio/taller-estilos.mjs');
  const p = promptArquitectoEstilos({ mensaje: 'hazme un estilo de cine con rodaje', borrador: { skillMd: '', archivos: [] } });
  assert.match(p, /MATERIAL GRABADO Y MONTAJE/);
  assert.match(p, /material\/indice\.md/);
  assert.match(p, /archivo \| tipo \| toma o fondo \| planos/);
  assert.match(p, /pantalla verde/);
  assert.match(p, /detectar-croma/);
});
