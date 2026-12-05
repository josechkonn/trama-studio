import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  esModoDirecto,
  esAprobacionFase,
  buildPropuestaIdeaPrompt,
  parseIdeaPropuesta,
  limpiarJsonDeChat
} from '../resources/motor/director-fases.mjs';

test('esModoDirecto: detecta peticiones explícitas de saltar pausas', () => {
  assert.equal(esModoDirecto('Hacerlo directo hasta el video'), true);
  assert.equal(esModoDirecto('hazlo directo sin pausas'), true);
  assert.equal(esModoDirecto('sin preguntar nada, genera el video'), true);
  assert.equal(esModoDirecto('Explica cómo funciona la fotosíntesis'), false);
});

test('esAprobacionFase: distingue aprobación de idea y de guion', () => {
  assert.equal(esAprobacionFase('Aprobar idea y escribir guion', 'idea'), true);
  assert.equal(esAprobacionFase('dale adelante', 'idea'), true);
  assert.equal(esAprobacionFase('cambia el enfoque a algo más técnico', 'idea'), false);

  assert.equal(esAprobacionFase('Aprobar guion y producir video', 'guion'), true);
  assert.equal(esAprobacionFase('sí, renderiza el video', 'guion'), true);
  assert.equal(esAprobacionFase('ajusta el hook de la escena 1', 'guion'), false);
});

test('parseIdeaPropuesta: lee idea.json de disco o bloque JSON en texto', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-idea-'));
  try {
    writeFileSync(join(dir, 'idea.json'), JSON.stringify({
      titulo: 'IA en 2026',
      resumen: 'Cómo cambian los agentes.',
      enfoque: 'Práctico y directo',
      hook: '¿Sabías que ya no programas solo?',
      hallazgos: ['Dato 1', 'Dato 2'],
      estructura: ['Gancho', 'Desarrollo', 'Cierre'],
      duracionSugeridaSeg: 60
    }));
    const desdeDisco = parseIdeaPropuesta('', dir);
    assert.equal(desdeDisco?.titulo, 'IA en 2026');
    assert.equal(desdeDisco?.enfoque, 'Práctico y directo');
    assert.deepEqual(desdeDisco?.hallazgos, ['Dato 1', 'Dato 2']);

    const desdeTexto = parseIdeaPropuesta('Propuesta:\n```json\n{"titulo":"Solo texto","hook":"Hook X","enfoque":"Visual"}\n```', join(dir, 'no-existe'));
    assert.equal(desdeTexto?.titulo, 'Solo texto');
    assert.equal(desdeTexto?.hook, 'Hook X');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildPropuestaIdeaPrompt: exige investigar, guardar idea.json y detenerse sin producir video aún', () => {
  const prompt = buildPropuestaIdeaPrompt({
    instrucciones: 'Habla en español.',
    topic: 'Cómo funciona WebGPU',
    style: 'libre',
    format: 'vertical',
    durationSeconds: 60,
    cwd: '/tmp/proyecto'
  });
  assert.match(prompt, /PARADA 1/);
  assert.match(prompt, /idea\.json/);
  assert.match(prompt, /NO escribas todavía el guion completo ni sintetices voz ni renderices video/i);
  assert.match(prompt, /Aprobar idea y escribir guion/);
});

test('clasificarIntencionDirector con checkpointFlow: 2 paradas en todos los estilos incluido Libre', async () => {
  const { clasificarIntencionDirector } = await import('../server.mjs');

  const nuevoLibre = clasificarIntencionDirector('Explica qué es WebGPU', {
    checkpointFlow: true, style: 'libre', hasIdea: false, hasGuion: false, hasVideo: false
  });
  assert.equal(nuevoLibre.intent, 'proponer_idea');

  const nuevo3d = clasificarIntencionDirector('Explica qué es WebGPU', {
    checkpointFlow: true, style: 'explicativo-3d', hasIdea: false, hasGuion: false, hasVideo: false
  });
  assert.equal(nuevo3d.intent, 'proponer_idea');

  const directoLibre = clasificarIntencionDirector('Hacerlo directo hasta el video sobre WebGPU', {
    checkpointFlow: true, style: 'libre', hasIdea: false, hasGuion: false, hasVideo: false
  });
  assert.equal(directoLibre.intent, 'producir_libre');
  assert.equal(directoLibre.modoDirecto, true);

  const aprobarIdea = clasificarIntencionDirector('Aprobar idea y escribir guion', {
    checkpointFlow: true, style: 'libre', hasIdea: true, hasGuion: false, hasVideo: false
  });
  assert.equal(aprobarIdea.intent, 'crear_guion');

  const ajustarIdea = clasificarIntencionDirector('Cambia el enfoque a algo más visual y menos técnico', {
    checkpointFlow: true, style: 'explicativo-3d', hasIdea: true, hasGuion: false, hasVideo: false
  });
  assert.equal(ajustarIdea.intent, 'ajustar_idea');

  const aprobarGuionLibre = clasificarIntencionDirector('Aprobar guion y producir video', {
    checkpointFlow: true, style: 'libre', hasIdea: true, hasGuion: true, hasVideo: false
  });
  assert.equal(aprobarGuionLibre.intent, 'producir_libre');

  const planRodaje = clasificarIntencionDirector('Aprobar guion y hacer plan de rodaje', {
    checkpointFlow: true, style: 'personalizado', hasIdea: true, hasGuion: true, hasVideo: false
  });
  assert.notEqual(planRodaje.intent, 'generar_voz');
  const conVoz = clasificarIntencionDirector('Aprobar guion y generar locución con Achird', {
    checkpointFlow: true, style: 'personalizado', hasIdea: true, hasGuion: true, hasVideo: false
  });
  assert.equal(conVoz.intent, 'generar_voz');
  const grabarYo = clasificarIntencionDirector('La voz en off la grabo yo', {
    checkpointFlow: true, style: 'personalizado', hasIdea: true, hasGuion: true, hasVideo: false
  });
  assert.equal(grabarYo.intent, 'subir_voz');

  const planRodajeLibre = clasificarIntencionDirector('Aprobar guion y hacer plan de rodaje', {
    checkpointFlow: true, style: 'libre', hasIdea: true, hasGuion: true, hasVideo: false
  });
  assert.notEqual(planRodajeLibre.intent, 'producir_libre');
  assert.notEqual(planRodajeLibre.intent, 'generar_voz');
  const planRodajeCompositor = clasificarIntencionDirector('Aprobar guion y hacer plan de rodaje', {
    checkpointFlow: true, style: 'compositor', hasIdea: true, hasGuion: true, hasVideo: false
  });
  assert.notEqual(planRodajeCompositor.intent, 'generar_voz');

  const editarGuionLibre = clasificarIntencionDirector('Cambia el hook de la escena 1 del guion', {
    checkpointFlow: true, style: 'libre', hasIdea: true, hasGuion: true, hasVideo: false
  });
  assert.equal(editarGuionLibre.intent, 'editar_guion');
});

test('limpiarJsonDeChat: elimina bloques json cercados y objetos sueltos conservando prosa', () => {
  const conBloque = 'Ya quedó listo el guion en 4 escenas.\n\n```json\n{"idea":{"tema":"Test"},"guion":{"escenas":[]}}\n```\n\n¿Lo aprobamos?';
  assert.equal(limpiarJsonDeChat(conBloque), 'Ya quedó listo el guion en 4 escenas.\n\n¿Lo aprobamos?');

  const conSueto = 'Propuesta lista.\n\n{\n  "titulo": "Demo",\n  "hook": "Hola"\n}';
  assert.equal(limpiarJsonDeChat(conSueto), 'Propuesta lista.');
});

test('parseIdeaPropuesta y buildPropuestaIdeaPrompt incluyen comoHacerlo y prohíben pegar JSON en el chat', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-idea-como-'));
  try {
    writeFileSync(join(dir, 'idea.json'), JSON.stringify({
      titulo: 'Demo',
      resumen: 'Qué haremos',
      enfoque: 'Ángulo',
      comoHacerlo: 'Vertical 9:16 con cortes cada 3 s y subtítulos dinámicos',
      hook: 'Hook'
    }));
    const idea = parseIdeaPropuesta('', dir);
    assert.equal(idea?.comoHacerlo, 'Vertical 9:16 con cortes cada 3 s y subtítulos dinámicos');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  const prompt = buildPropuestaIdeaPrompt({ topic: 'WebGPU', style: 'libre', cwd: '/tmp/p' });
  assert.match(prompt, /comoHacerlo/);
  assert.match(prompt, /NO pegues.*JSON/i);
});

test('clasificarIntencionDirector en Etapa 1 no bloquea briefs de video explicativo que mencionan voz, animaciones o armar el video', async () => {
  const { clasificarIntencionDirector } = await import('../server.mjs');
  const etapa1 = { checkpointFlow: true, style: 'explicativo-3d', hasIdea: false, hasGuion: false, hasVoz: false, hasVideo: false, etapaActual: 'idea' };

  assert.equal(
    clasificarIntencionDirector('Haz un video explicativo usando la voz de Achird sobre cómo funciona la memoria RAM', etapa1).intent,
    'proponer_idea'
  );
  assert.equal(
    clasificarIntencionDirector('Quiero armar el video explicativo sobre cómo funciona Bitcoin con animaciones 3D', etapa1).intent,
    'proponer_idea'
  );
  assert.equal(
    clasificarIntencionDirector('Crea un video explicativo sobre cómo mejorar el video en YouTube sin cámara cara', etapa1).intent,
    'proponer_idea'
  );
  assert.equal(
    clasificarIntencionDirector('Hacerlo directo hasta el video explicativo sobre WebGPU usando mi propia voz', etapa1).intent,
    'crear_guion'
  );

  // Comandos sueltos de etapa sin tema siguen bloqueados en Etapa 1
  assert.equal(clasificarIntencionDirector('cambia el video', etapa1).intent, 'bloqueo_secuencia');
  assert.equal(clasificarIntencionDirector('exporta el video', etapa1).intent, 'bloqueo_secuencia');
  assert.equal(clasificarIntencionDirector('ir a voz', etapa1).intent, 'bloqueo_secuencia');
});
