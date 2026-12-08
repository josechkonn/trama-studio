import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { guardarEstiloUsuario } from '../resources/motor/estilos-paquete.mjs';
import { seccionEstiloUsuario, aplicarCapacidadesAIntencion } from '../resources/motor/estilo-usuario-runtime.mjs';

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

const interfazEdicion = {
  etapas: { idea: false, guion: false },
  voz: { origen: 'grabacion', requerida: 'obligatoria' },
  entradas: { grabacionesVideo: 'obligatoria', adjuntos: ['video'] },
  formatos: ['vertical'],
  camposPropios: [
    { id: 'intensidad-cortes', tipo: 'select', etiqueta: 'Intensidad de cortes', opciones: [{ valor: 'suave', etiqueta: 'Suave' }, { valor: 'frenetica', etiqueta: 'Frenética' }], defecto: 'suave', destino: 'director' },
    { id: 'subtitulos-grandes', tipo: 'toggle', etiqueta: 'Subtítulos grandes', defecto: false, destino: 'render' },
    { id: 'tono', tipo: 'texto', etiqueta: 'Tono', defecto: 'serio', destino: 'ambos' }
  ]
};

async function estiloConInterfaz(ws) {
  await guardarEstiloUsuario(ws, {
    manifest: { ...manifest, motorBase: 'video-propio', etapas: [manifest.etapas[1]] },
    skillMd,
    archivosExtra: [
      { ruta: 'interfaz.json', datos: JSON.stringify(interfazEdicion) },
      { ruta: 'skills/ritmo.md', datos: '# Ritmo y color' }
    ]
  });
}

test('los controles del estilo elegidos se filtran por destino y por enfoque', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await estiloConInterfaz(ws);
    const args = { workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s', valores: { 'intensidad-cortes': 'frenetica', 'subtitulos-grandes': true, tono: 'épico' } };
    const dir = await seccionEstiloUsuario({ ...args, enfoque: 'director' });
    assert.match(dir, /CONTROLES DEL ESTILO ELEGIDOS POR EL USUARIO:/);
    assert.match(dir, /- Intensidad de cortes \(intensidad-cortes\): frenetica/);
    assert.match(dir, /- Tono \(tono\): épico/);
    assert.doesNotMatch(dir, /subtitulos-grandes/);
    const por = await seccionEstiloUsuario(args);
    assert.equal(por, dir, 'el enfoque por defecto es director');
    const render = await seccionEstiloUsuario({ ...args, enfoque: 'render' });
    assert.match(render, /- Subtítulos grandes \(subtitulos-grandes\): true/);
    assert.match(render, /- Tono \(tono\): épico/);
    assert.doesNotMatch(render, /intensidad-cortes/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('enfoque render pide aplicar los archivos visuales del paquete y difiere del director', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await estiloConInterfaz(ws);
    const args = { workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' };
    const dir = await seccionEstiloUsuario(args);
    const render = await seccionEstiloUsuario({ ...args, enfoque: 'render' });
    assert.notEqual(render, dir);
    assert.match(render, /ESTILO DEL CREADOR/);
    assert.match(render, /color/i);
    assert.match(render, /composici[oó]n/i);
    assert.match(render, /ritmo/i);
    assert.match(render, /skills\/ritmo\.md/);
    assert.match(render, /restricciones t[eé]cnicas/i);
    assert.doesNotMatch(render, /ETAPAS DEL ESTILO/);
    assert.doesNotMatch(render, /CONTROLES DEL ESTILO ELEGIDOS/, 'sin valores no hay bloque');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('el director recibe el resumen de capacidades del estilo', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await estiloConInterfaz(ws);
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, /CAPACIDADES DEL ESTUDIO PARA ESTE ESTILO/);
    assert.match(s, /idea: no/i);
    assert.match(s, /guion: no/i);
    assert.match(s, /grabaciones de video: obligatoria/i);
    assert.match(s, /formatos: vertical/i);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

const capBase = (o = {}) => ({
  modo: 'guionado',
  etapas: { idea: true, guion: true },
  voz: { origen: 'sintetica', modos: ['ai-studio', 'elevenlabs', 'voicestudio', 'custom-upload'], requerida: 'opcional' },
  entradas: { grabacionesVideo: 'no', adjuntos: ['imagen'] },
  ...o
});

test('aplicarCapacidadesAIntencion: sin estilo propio la decisión no cambia', () => {
  const d = { intent: 'proponer_idea', allowed: true };
  assert.deepEqual(aplicarCapacidadesAIntencion({ intent: d, cap: null, proyecto: {} }), { intent: d });
  assert.deepEqual(aplicarCapacidadesAIntencion({ intent: d, cap: capBase(), proyecto: {} }), { intent: d });
});

test('aplicarCapacidadesAIntencion: sin etapa idea va directo al guion', () => {
  const cap = capBase({ etapas: { idea: false, guion: true } });
  for (const intent of ['proponer_idea', 'ajustar_idea']) {
    const r = aplicarCapacidadesAIntencion({ intent: { intent, allowed: true, etapaActual: 'idea' }, cap, proyecto: {} });
    assert.equal(r.intent.intent, 'crear_guion');
    assert.equal(r.bloqueo, undefined);
  }
});

test('aplicarCapacidadesAIntencion: sin etapa guion el guion se crea y avanza solo', () => {
  const cap = capBase({ etapas: { idea: true, guion: false } });
  const r = aplicarCapacidadesAIntencion({ intent: { intent: 'crear_guion', allowed: true }, cap, proyecto: {} });
  assert.equal(r.intent.intent, 'crear_guion');
  assert.equal(r.intent.autoAvanzar, true);
  const idea = aplicarCapacidadesAIntencion({ intent: { intent: 'proponer_idea' }, cap: capBase({ etapas: { idea: false, guion: false } }), proyecto: {} });
  assert.equal(idea.intent.intent, 'crear_guion');
  assert.equal(idea.intent.autoAvanzar, true);
});

test('aplicarCapacidadesAIntencion: grabaciones obligatorias bloquean la producción si faltan', () => {
  const cap = capBase({ entradas: { grabacionesVideo: 'obligatoria', adjuntos: ['video'] } });
  const r = aplicarCapacidadesAIntencion({ intent: { intent: 'montar_video' }, cap, proyecto: { grabaciones: 0 } });
  assert.equal(r.bloqueo, 'Este estilo necesita tus grabaciones de video antes de producir. Súbelas con el clip o arrastrándolas al chat.');
  const ok = aplicarCapacidadesAIntencion({ intent: { intent: 'montar_video' }, cap, proyecto: { grabaciones: 2 } });
  assert.equal(ok.bloqueo, undefined);
  const chat = aplicarCapacidadesAIntencion({ intent: { intent: 'chat' }, cap, proyecto: { grabaciones: 0 } });
  assert.equal(chat.bloqueo, undefined);
});

test('aplicarCapacidadesAIntencion: voz solo con audio propio no sintetiza', () => {
  const cap = capBase({ voz: { origen: 'sintetica', modos: ['custom-upload'], requerida: 'obligatoria' } });
  const r = aplicarCapacidadesAIntencion({ intent: { intent: 'generar_voz' }, cap, proyecto: {} });
  assert.equal(r.bloqueo, 'Este estilo usa tu propio audio: súbelo en la etapa de Voz.');
  const otra = aplicarCapacidadesAIntencion({ intent: { intent: 'subir_voz' }, cap, proyecto: {} });
  assert.equal(otra.bloqueo, undefined);
});

test('an explicit null style id clears the persisted style; an absent id keeps it', async () => {
  const { estiloUsuarioParaManifest, conEstiloDelProyecto } = await import('../resources/motor/estilo-usuario-runtime.mjs');
  const prior = { estiloUsuario: { id: 'mi-estilo', campos: { a: 1 } } };
  assert.deepEqual(estiloUsuarioParaManifest({}, prior), prior.estiloUsuario);
  assert.equal(estiloUsuarioParaManifest({ estiloUsuarioId: null }, prior), null);
  const estado = { id: 'mi-estilo', campos: { a: 1 } };
  assert.equal(conEstiloDelProyecto({}, estado).estiloUsuarioId, 'mi-estilo');
  assert.equal(conEstiloDelProyecto({ estiloUsuarioId: null }, estado).estiloUsuarioId, null);
});

test('seccionEstiloUsuario obliga al director a verificar antes de afirmar y a pedir solo lo que falta de la etapa', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await guardarEstiloUsuario(ws, { manifest, skillMd, archivosExtra: [{ ruta: 'skills/composicion.md', datos: '# Regla de tercios' }] });
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/app/motor', skillsDir: '/app/skills' });
    assert.match(s, /VERACIDAD Y AVANCE/);
    assert.match(s, /abre el archivo/i);
    assert.match(s, /nunca digas que revisaste/i);
    assert.match(s, /testimonio|hechos reales/i);
    assert.match(s, /una sola pregunta/i);
    assert.match(s, /quién define el guion/i);
    assert.match(s, /se muestran solos en el estudio/i);
    assert.match(s, /grabaciones previas|ya grabado/i);
    assert.match(s, /no pidas.*(grabación|tomas|material)/i);
    // Render phase keeps its own, shorter contract.
    const r = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/app/motor', skillsDir: '/app/skills', enfoque: 'render' });
    assert.doesNotMatch(r, /VERACIDAD Y AVANCE/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('con controles propios el director no repregunta lo elegido y sabe cambiarlo con el MCP ajustes-estilo', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await estiloConInterfaz(ws);
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, /AJUSTES DEL ESTILO/);
    assert.match(s, /no vuelvas a preguntar/i);
    assert.match(s, /cambiar_ajuste/);
    assert.match(s, /leer_ajustes/);
    // A style without controls of its own gets no such block.
    await guardarEstiloUsuario(ws, { manifest: { ...manifest, id: 'sin-campos', nombre: 'Sin campos' }, skillMd });
    const n = await seccionEstiloUsuario({ workspace: ws, id: 'sin-campos', motorDir: '/m', skillsDir: '/s' });
    assert.doesNotMatch(n, /AJUSTES DEL ESTILO/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('con paneles Material y Mesa el director sabe dónde queda lo que crea y no promete paneles que no existen', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await guardarEstiloUsuario(ws, {
      manifest: { ...manifest, motorBase: 'video-propio', etapas: [manifest.etapas[1]] },
      skillMd,
      archivosExtra: [{ ruta: 'interfaz.json', datos: JSON.stringify({ paneles: { mesa: true, archivos: true } }) }]
    });
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, /MATERIAL Y MESA/);
    assert.match(s, /pestaña Material/i);
    assert.match(s, /mesa-trama/);
    assert.match(s, /publicar/);
    assert.match(s, /no digas que algo está en un panel/i);
    await guardarEstiloUsuario(ws, { manifest: { ...manifest, id: 'sin-paneles', nombre: 'Sin paneles' }, skillMd });
    assert.doesNotMatch(await seccionEstiloUsuario({ workspace: ws, id: 'sin-paneles', motorDir: '/m', skillsDir: '/s' }), /MATERIAL Y MESA/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('con paneles.referencias el director dibuja una referencia por plano con el MCP referencias-plano; sin él no', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await guardarEstiloUsuario(ws, {
      manifest: { ...manifest, motorBase: 'personalizado' },
      skillMd,
      archivosExtra: [{ ruta: 'interfaz.json', datos: JSON.stringify({ paneles: { referencias: true } }) }]
    });
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, /REFERENCIAS DE PLANO/);
    assert.match(s, /referencias-plano/);
    assert.match(s, /generar_referencias/);
    assert.match(s, /guiones\/referencias\.json/);
    assert.match(s, /escala/);
    assert.match(s, /pestaña Referencias/);
    assert.match(s, /primer término = profundidadM negativa/);
    assert.match(s, /registrar_ilustracion/);
    assert.match(s, /lámina de rodaje/);
    await guardarEstiloUsuario(ws, { manifest: { ...manifest, id: 'sin-ref', nombre: 'Sin ref' }, skillMd });
    assert.doesNotMatch(await seccionEstiloUsuario({ workspace: ws, id: 'sin-ref', motorDir: '/m', skillsDir: '/s' }), /REFERENCIAS DE PLANO/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('el director pregunta quién hace la voz en off con los proveedores del estilo y no la exige para preproducción', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await guardarEstiloUsuario(ws, { manifest: { ...manifest, motorBase: 'personalizado' }, skillMd });
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, /VOZ EN OFF/);
    assert.match(s, /plan de rodaje/);
    for (const o of ['La voz en off la grabo yo', 'Generar locución con Achird (Google AI Studio)', 'Generar locución con VoiceStudio', 'Generar locución con ElevenLabs']) assert.ok(s.includes(o), o);
    await guardarEstiloUsuario(ws, {
      manifest: { ...manifest, id: 'solo-propia', nombre: 'Solo propia', motorBase: 'personalizado' }, skillMd,
      archivosExtra: [{ ruta: 'interfaz.json', datos: JSON.stringify({ voz: { modos: ['custom-upload', 'voicestudio'] } }) }]
    });
    const p = await seccionEstiloUsuario({ workspace: ws, id: 'solo-propia', motorDir: '/m', skillsDir: '/s' });
    assert.ok(p.includes('La voz en off la grabo yo') && p.includes('Generar locución con VoiceStudio'));
    assert.ok(!p.includes('Generar locución con ElevenLabs'));
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

async function estiloConVozPropia(ws, edicionGrabacion) {
  await guardarEstiloUsuario(ws, {
    manifest: { ...manifest, motorBase: 'compositor' },
    skillMd,
    archivosExtra: [
      { ruta: 'interfaz.json', datos: JSON.stringify(edicionGrabacion ? { voz: { edicionGrabacion } } : { voz: { requerida: 'opcional' } }) },
      { ruta: 'skills/composicion.md', datos: '# Composición' }
    ]
  });
}

test('voz.edicionGrabacion editar-y-alinear: the creator\'s voice is cleaned, trimmed and sets the video timeline', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await estiloConVozPropia(ws, 'editar-y-alinear');
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, /VOZ GRABADA POR EL CREADOR/);
    assert.match(s, /limpia/i);
    assert.match(s, /repeticiones|tomas falsas/i);
    assert.match(s, /reloj/i);
    assert.match(s, /no preguntes/i);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('voz.edicionGrabacion limpiar: cleans and trims but keeps the planned timeline; absent: no block', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await estiloConVozPropia(ws, 'limpiar');
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, /VOZ GRABADA POR EL CREADOR/);
    assert.doesNotMatch(s, /reloj/i);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
  const ws2 = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await estiloConVozPropia(ws2, null);
    const s = await seccionEstiloUsuario({ workspace: ws2, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.doesNotMatch(s, /VOZ GRABADA POR EL CREADOR/);
  } finally {
    rmSync(ws2, { recursive: true, force: true });
  }
});

test('a style that records material tells the director to cut out only green-screen takes', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    const conMaterial = { ...interfazEdicion, paneles: { ...(interfazEdicion.paneles || {}), material: true } };
    await guardarEstiloUsuario(ws, { manifest: { ...manifest, motorBase: 'video-propio', etapas: [manifest.etapas[1]] }, skillMd, archivosExtra: [{ ruta: 'interfaz.json', datos: JSON.stringify(conMaterial) }] });
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.match(s, /scripts\/detectar-croma\.mjs/);
    assert.match(s, /fondo real/);
    assert.match(s, /material\/indice\.md/);
    assert.match(s, /scripts\/grabar-pantalla\.mjs/);
    assert.match(s, /como en Video explicativo/);
    assert.match(s, /modo grabación/);
    assert.doesNotMatch(s, /permiso de macOS/);
    const render = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s', enfoque: 'render' });
    assert.doesNotMatch(render, /detectar-croma/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('a style without recorded material gets no green-screen rule', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-estilo-rt-'));
  try {
    await estiloConInterfaz(ws);
    const s = await seccionEstiloUsuario({ workspace: ws, id: 'cine-noir', motorDir: '/m', skillsDir: '/s' });
    assert.doesNotMatch(s, /detectar-croma/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
