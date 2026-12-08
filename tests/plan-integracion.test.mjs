import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { guardarEstiloUsuario } from '../resources/motor/estilos-paquete.mjs';
import {
  escenasParaPlan, estiloParaPlan, seccionPlanEscenas, previosDelEstilo, ejecutarPlanificacion,
  debeAplicarPlanes, prepararConPlanes, promptAplicarPlanes, NOTA_APLICAR_PLANES_FLUJO,
  escenasDeGrabaciones, escenasEstimadas
} from '../resources/motor/plan-escenas/integracion.mjs';

const manifestBase = {
  id: 'cine-noir', nombre: 'Cine Noir', descripcion: 'Contraste duro.', motorBase: 'flujo', schemaVersion: 1,
  etapas: [{ nombre: 'Video', listo: 'videos/**/*.mp4', fase: 'video' }]
};
const skillMd = '---\nname: cine-noir\ndescription: Cine.\n---\n\n## Formato\nVertical.';

async function montarEstilo(ws, { planificacion } = {}) {
  const archivosExtra = [{ ruta: 'skills/luz.md', datos: '# luz' }];
  if (planificacion) archivosExtra.push({ ruta: 'planificacion.json', datos: JSON.stringify(planificacion) });
  await guardarEstiloUsuario(ws, { manifest: manifestBase, skillMd, archivosExtra });
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'plan-integ-'));

test('escenasParaPlan reparte palabras por escena con el segundo relativo al inicio de la escena', () => {
  const manifest = {
    fps: 30,
    scenes: [{ id: 'a', title: 'Uno', text: 'hola mundo', duration: 2 }, { id: 'b', title: 'Dos', text: 'adios', duration: 3 }],
    words: [{ text: 'hola', start: 0.2, end: 0.5 }, { text: 'mundo', start: 1, end: 1.5 }, { text: 'adios', start: 2.5, end: 3 }]
  };
  const e = escenasParaPlan(manifest);
  assert.equal(e.length, 2);
  assert.deepEqual(e[0], { id: 'a', numero: 1, texto: 'hola mundo', duracion: 2, palabras: [{ t: 0.2, palabra: 'hola' }, { t: 1, palabra: 'mundo' }] });
  assert.deepEqual(e[1].palabras, [{ t: 0.5, palabra: 'adios' }]);
  assert.equal(e[1].numero, 2);
});

test('escenasParaPlan usa las palabras de cada escena cuando el manifest no trae palabras globales', () => {
  const e = escenasParaPlan({
    scenes: [{ id: 'x', title: 'T', text: 'a', duration: 1 }],
    escenas: [{ id: 'e01', numero: 1, titulo: 'T', locucion: 'tutorial paso', duracion: 4, palabras: [{ t: 0.1, w: 'tutorial' }] }]
  });
  assert.deepEqual(e, [{ id: 'e01', numero: 1, texto: 'tutorial paso', duracion: 4, palabras: [{ t: 0.1, palabra: 'tutorial' }] }]);
  assert.deepEqual(escenasParaPlan({ scenes: [{ id: 'k', title: 'K', text: 'solo texto', duration: 1.5 }] })[0].palabras, []);
});

test('estiloParaPlan devuelve null para nativos y para estilos inexistentes o con planificacion desactivada', async () => {
  const ws = tmp();
  try {
    assert.equal(await estiloParaPlan(ws, null), null);
    assert.equal(await estiloParaPlan(ws, undefined), null);
    assert.equal(await estiloParaPlan(ws, { id: 'no-existe' }), null);
    await montarEstilo(ws, { planificacion: { version: 1, activa: false } });
    assert.equal(await estiloParaPlan(ws, { id: 'cine-noir' }), null);
  } finally { fs.rmSync(ws, { recursive: true, force: true }); }
});

test('estiloParaPlan completa los valores por defecto cuando el estilo no define planificacion', async () => {
  const ws = tmp();
  try {
    await montarEstilo(ws);
    const e = await estiloParaPlan(ws, { id: 'cine-noir' });
    assert.equal(e.nombre, 'Cine Noir');
    assert.equal(e.dir, path.join(ws, 'estilos-usuario', 'cine-noir'));
    assert.equal(e.planificacion.activa, true);
    assert.deepEqual(e.planificacion.tomas, { min: 1, max: 6 });
    assert.ok(e.planificacion.dimensiones.includes('luz'));
  } finally { fs.rmSync(ws, { recursive: true, force: true }); }
});

test('seccionPlanEscenas da solo rutas, nunca el contenido de los planes', () => {
  const s = seccionPlanEscenas('/p/planes');
  assert.match(s, /[\\/]p[\\/]planes[\\/]indice\.json/);
  assert.match(s, /escena-NN\.json/);
  assert.match(s, /toma por toma/);
  assert.match(s, /si una escena no tiene plan, constrúyela como siempre/);
});

test('previosDelEstilo resume los ultimos 3 indices de otros proyectos del mismo estilo', () => {
  const ws = tmp();
  try {
    const crear = (nombre, estilo, resumen, mtime, variante = null) => {
      const dir = path.join(ws, 'video-projects', nombre);
      fs.mkdirSync(path.join(dir, 'planes'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ estiloUsuario: { id: estilo, campos: {} } }));
      const f = path.join(dir, 'planes', 'indice.json');
      fs.writeFileSync(f, JSON.stringify({ version: 1, estilo: 'X', variante, escenas: [{ numero: 1, archivo: 'escena-01.json', tomas: 2, resumen }] }));
      fs.utimesSync(f, mtime, mtime);
      return dir;
    };
    crear('p1', 'cine-noir', 'resumen uno', 1000);
    crear('p2', 'cine-noir', 'resumen dos', 2000);
    crear('p3', 'cine-noir', 'resumen tres', 3000, 'frio');
    crear('p4', 'cine-noir', 'resumen cuatro', 4000);
    crear('otro', 'otro-estilo', 'ajeno', 5000);
    const actual = crear('actual', 'cine-noir', 'este mismo', 6000);
    const previos = previosDelEstilo(ws, 'cine-noir', path.join(actual, 'planes'));
    assert.equal(previos.length, 3);
    assert.match(previos[0], /resumen cuatro/);
    assert.ok(previos.every((p) => !/ajeno|este mismo|resumen uno/.test(p)));
    assert.ok(previos.every((p) => !p.includes('\n')));
    assert.match(previos[1], /frio/);
    assert.deepEqual(previosDelEstilo(path.join(ws, 'vacio'), 'cine-noir', null), []);
  } finally { fs.rmSync(ws, { recursive: true, force: true }); }
});

test('ejecutarPlanificacion no planifica un estilo nativo y no toca la tarjeta', async () => {
  const ws = tmp();
  try {
    let llamado = 0;
    const eventos = [];
    const r = await ejecutarPlanificacion({
      workspace: ws, estiloUsuario: null, escenas: [{ id: 'a', numero: 1, texto: 't', duracion: 2 }], dirProyecto: ws,
      ejecutarIA: async () => '', onEvent: (e) => eventos.push(e), planificar: async () => { llamado++; }
    });
    assert.equal(r, null);
    assert.equal(llamado, 0);
    assert.deepEqual(eventos, []);
  } finally { fs.rmSync(ws, { recursive: true, force: true }); }
});

test('ejecutarPlanificacion reporta una sola tarjeta t_planes, filtra campos por destino y lista las escenas fallidas', async () => {
  const ws = tmp();
  try {
    await guardarEstiloUsuario(ws, {
      manifest: manifestBase, skillMd,
      archivosExtra: [{ ruta: 'interfaz.json', datos: JSON.stringify({
        version: 1,
        camposPropios: [
          { id: 'tono', tipo: 'select', etiqueta: 'Tono', opciones: [{ valor: 'a', etiqueta: 'A' }, { valor: 'b', etiqueta: 'B' }], defecto: 'a', destino: 'render' },
          { id: 'solo-guion', tipo: 'texto', etiqueta: 'Solo guion', defecto: 'x', destino: 'director' }
        ]
      }) }]
    });
    const escenas = [{ id: 'a', numero: 1, texto: 'uno', duracion: 2 }, { id: 'b', numero: 2, texto: 'dos', duracion: 2 }, { id: 'c', numero: 3, texto: 'tres', duracion: 2 }];
    const eventos = [];
    let recibido;
    const r = await ejecutarPlanificacion({
      workspace: ws, estiloUsuario: { id: 'cine-noir', campos: { tono: 'b', 'solo-guion': 'y' } }, escenas, dirProyecto: path.join(ws, 'proy'),
      formato: 'vertical', ejecutarIA: async () => '', eficiencia: 'EFI', onEvent: (e) => eventos.push(e),
      planificar: async (args) => {
        recibido = args;
        args.onEvento({ type: 'plan_escena', numero: 1, estado: 'lista' });
        args.onEvento({ type: 'plan_escena', numero: 2, estado: 'reutilizada' });
        args.onEvento({ type: 'plan_escena', numero: 3, estado: 'fallida' });
        return { indice: {}, fallidas: [3] };
      }
    });
    assert.deepEqual(recibido.campos, { tono: 'b' });
    assert.equal(recibido.estilo.nombre, 'Cine Noir');
    assert.equal(recibido.eficiencia, 'EFI');
    assert.equal(recibido.formato, 'vertical');
    assert.equal(r.dirPlanes, path.join(ws, 'proy', 'planes'));
    assert.deepEqual({ total: r.total, ok: r.ok, reutilizadas: r.reutilizadas, fallidas: r.fallidas }, { total: 3, ok: 2, reutilizadas: 1, fallidas: [3] });
    assert.equal(eventos[0].type, 'tool_start');
    assert.equal(eventos[0].tool.id, 't_planes');
    assert.equal(eventos[0].tool.name, 'Planificar escenas');
    assert.match(eventos[0].tool.target, /3 escenas · Cine Noir/);
    const progreso = eventos.filter((e) => e.type === 'tool_progress');
    assert.ok(progreso.every((e) => e.toolId === 't_planes'));
    assert.ok(progreso.some((e) => /Escena 1: lista/.test(e.message)));
    assert.ok(progreso.some((e) => /Escena 2: reutilizada/.test(e.message)));
    assert.ok(progreso.some((e) => /Escena 3: fallida/.test(e.message)));
    const fin = eventos.at(-1);
    assert.equal(fin.type, 'tool_complete');
    assert.equal(fin.toolId, 't_planes');
    assert.match(fin.output, /2\/3 escenas planificadas/);
    assert.match(fin.output, /3/);
    assert.equal(eventos.filter((e) => e.type === 'tool_start').length, 1);
  } finally { fs.rmSync(ws, { recursive: true, force: true }); }
});

test('ejecutarPlanificacion devuelve null y cierra la tarjeta si el planificador revienta entero', async () => {
  const ws = tmp();
  try {
    await montarEstilo(ws);
    const eventos = [];
    const r = await ejecutarPlanificacion({
      workspace: ws, estiloUsuario: { id: 'cine-noir', campos: {} }, escenas: [{ id: 'a', numero: 1, texto: 't', duracion: 2 }], dirProyecto: ws,
      ejecutarIA: async () => '', onEvent: (e) => eventos.push(e), planificar: async () => { throw new Error('disco lleno'); }
    });
    assert.equal(r, null);
    assert.equal(eventos.at(-1).type, 'tool_complete');
    assert.match(eventos.at(-1).output, /disco lleno/);
  } finally { fs.rmSync(ws, { recursive: true, force: true }); }
});

test('debeAplicarPlanes omite la pasada cuando todo se reutilizo y el destino es mas nuevo que los planes', () => {
  const dir = tmp();
  try {
    const dirPlanes = path.join(dir, 'planes');
    fs.mkdirSync(dirPlanes);
    const plan = path.join(dirPlanes, 'escena-01.json');
    fs.writeFileSync(plan, '{}');
    fs.utimesSync(plan, 1000, 1000);
    const destino = path.join(dir, 'flujo.json');
    fs.writeFileSync(destino, '{}');
    fs.utimesSync(destino, 2000, 2000);
    assert.equal(debeAplicarPlanes({ planes: null, archivoDestino: destino }), false);
    assert.equal(debeAplicarPlanes({ planes: { dirPlanes, total: 1, ok: 0, reutilizadas: 0 }, archivoDestino: destino }), false);
    assert.equal(debeAplicarPlanes({ planes: { dirPlanes, total: 1, ok: 1, reutilizadas: 1 }, archivoDestino: destino }), false);
    assert.equal(debeAplicarPlanes({ planes: { dirPlanes, total: 1, ok: 1, reutilizadas: 0 }, archivoDestino: destino }), true);
    fs.utimesSync(destino, 500, 500);
    assert.equal(debeAplicarPlanes({ planes: { dirPlanes, total: 1, ok: 1, reutilizadas: 1 }, archivoDestino: destino }), true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('prepararConPlanes: preparar, planificar, aplicar y volver a preparar, en ese orden', async () => {
  const orden = [];
  const manifest = { estiloUsuario: { id: 'cine-noir', campos: {} }, scenes: [{ id: 'a' }] };
  const planes = { dirPlanes: '/p/planes', total: 1, ok: 1, reutilizadas: 0, fallidas: [] };
  const r = await prepararConPlanes({
    preparar: async () => { orden.push('preparar'); return { manifest, n: orden.length }; },
    planificar: async (m) => { orden.push('planificar'); assert.equal(m, manifest); return planes; },
    aplicar: async (p) => { orden.push('aplicar'); assert.equal(p, planes); },
    onEvent: () => {}
  });
  assert.deepEqual(orden, ['preparar', 'planificar', 'aplicar', 'preparar']);
  assert.equal(r.n, 4);
});

test('prepararConPlanes: un estilo nativo (sin estiloUsuario) nunca llama al planificador', async () => {
  let planificado = 0;
  const r = await prepararConPlanes({
    preparar: async () => ({ manifest: { scenes: [] } }),
    planificar: async () => { planificado++; },
    aplicar: async () => { planificado++; },
    onEvent: () => {}
  });
  assert.equal(planificado, 0);
  assert.deepEqual(r, { manifest: { scenes: [] } });
});

test('prepararConPlanes: si planificar falla o no hay planes, entrega la primera preparacion sin romper la produccion', async () => {
  const eventos = [];
  let preparaciones = 0;
  const base = { preparar: async () => { preparaciones++; return { manifest: { estiloUsuario: { id: 'x' } } }; }, aplicar: async () => { throw new Error('no debe llamarse'); }, onEvent: (e) => eventos.push(e) };
  const a = await prepararConPlanes({ ...base, planificar: async () => { throw new Error('IA caida'); } });
  assert.equal(preparaciones, 1);
  assert.ok(a.manifest);
  assert.ok(eventos.some((e) => /IA caida/.test(JSON.stringify(e))));
  const b = await prepararConPlanes({ ...base, planificar: async () => null });
  assert.equal(preparaciones, 2);
  assert.ok(b.manifest);
  const c = await prepararConPlanes({ ...base, planificar: async () => ({ dirPlanes: '/p', total: 2, ok: 0, reutilizadas: 0, fallidas: [1, 2] }) });
  assert.equal(preparaciones, 3);
  assert.ok(c.manifest);
});

test('prepararConPlanes: si la pasada de aplicar falla conserva la primera preparacion; omitir salta la pasada', async () => {
  const eventos = [];
  let preparaciones = 0;
  const manifest = { estiloUsuario: { id: 'x' } };
  const planes = { dirPlanes: '/p', total: 1, ok: 1, reutilizadas: 0 };
  const base = { preparar: async () => { preparaciones++; return { manifest }; }, planificar: async () => planes, onEvent: (e) => eventos.push(e) };
  await prepararConPlanes({ ...base, aplicar: async () => { throw new Error('edicion rota'); } });
  assert.equal(preparaciones, 1);
  assert.ok(eventos.some((e) => /edicion rota/.test(JSON.stringify(e))));
  let aplicado = 0;
  await prepararConPlanes({ ...base, aplicar: async () => { aplicado++; }, omitir: () => true });
  assert.equal(aplicado, 0);
  assert.equal(preparaciones, 2);
  await assert.rejects(prepararConPlanes({ ...base, signal: { aborted: true }, aplicar: async () => { throw new Error('cancelado'); } }), /cancelado/);
});

test('promptAplicarPlanes para cartoon y tutorial apunta al archivo, a los planes y respeta la voz', () => {
  const comunes = { dirPlanes: '/inv/planes', estiloRender: 'ESTILO-RENDER', eficiencia: 'EFICIENCIA', instrucciones: 'INSTR', skillPath: '/skills/x/SKILL.md', formato: 'vertical' };
  const c = promptAplicarPlanes({ motor: 'cartoon-3d', archivoObjetivo: '/inv/cartoon/story.ts', ...comunes });
  assert.match(c, /\/inv\/cartoon\/story\.ts/);
  assert.match(c, /[\\/]inv[\\/]planes[\\/]indice\.json/);
  assert.match(c, /ESTILO-RENDER/);
  assert.match(c, /EFICIENCIA/);
  assert.match(c, /\/skills\/x\/SKILL\.md/);
  assert.match(c, /no cambies .*voz/i);
  const t = promptAplicarPlanes({ motor: 'tutorial-web', archivoObjetivo: '/inv/guiones/tutorial.json', ...comunes });
  assert.match(t, /guiones\/tutorial\.json/);
  assert.match(t, /zoom|cursor/i);
  assert.match(NOTA_APLICAR_PLANES_FLUJO, /planes\/indice\.json/);
  assert.match(NOTA_APLICAR_PLANES_FLUJO, /guiones\/flujo\.json/);
  assert.match(NOTA_APLICAR_PLANES_FLUJO, /toma por toma/);
});

test('escenasDeGrabaciones deriva escenas con los tiempos de la transcripcion del croquis', async () => {
  const croquis = { escenas: [{ numero: 1, nombre: 'Gancho', queDecir: 'hola mundo' }, { numero: 2, nombre: 'Cierre', queDecir: 'adios amigos' }] };
  const words = [{ text: 'hola', start: 0, end: 0.4 }, { text: 'mundo', start: 0.5, end: 1 }, { text: 'adios', start: 2, end: 2.4 }, { text: 'amigos', start: 2.5, end: 3 }];
  const r = await escenasDeGrabaciones({
    croquis, grabaciones: [{ path: '/g/a.mp4' }], transcribir: async () => words, duracionDe: async () => 4,
    alinear: () => ({ cuts: [0, 1.5, 4], durations: [1.5, 2.5] })
  });
  assert.equal(r.escenas.length, 2);
  assert.deepEqual(r.escenas[0], { id: 'e1', numero: 1, texto: 'hola mundo', duracion: 1.5, palabras: [{ t: 0, palabra: 'hola' }, { t: 0.5, palabra: 'mundo' }] });
  assert.deepEqual(r.escenas[1].palabras, [{ t: 0.5, palabra: 'adios' }, { t: 1, palabra: 'amigos' }]);
});

test('escenasDeGrabaciones explica por que omite la planificacion cuando no puede derivar tiempos', async () => {
  const croquis = { escenas: [{ numero: 1, queDecir: 'hola' }] };
  const sinTranscribir = await escenasDeGrabaciones({ croquis, grabaciones: [{ path: '/g/a.mp4' }], transcribir: async () => { throw new Error('sin modelo'); }, duracionDe: async () => 1 });
  assert.match(sinTranscribir.motivo, /sin modelo/);
  const sinGrabaciones = await escenasDeGrabaciones({ croquis, grabaciones: [], transcribir: async () => [], duracionDe: async () => 1 });
  assert.ok(sinGrabaciones.motivo);
  const sinTexto = await escenasDeGrabaciones({ croquis: { escenas: [{ numero: 1 }] }, grabaciones: [{ path: '/g/a.mp4' }], transcribir: async () => [], duracionDe: async () => 1 });
  assert.ok(sinTexto.motivo);
  const noAlinea = await escenasDeGrabaciones({ croquis, grabaciones: [{ path: '/g/a.mp4' }], transcribir: async () => [{ text: 'x', start: 0, end: 1 }], duracionDe: async () => 1, alinear: () => { throw new Error('no coincide'); } });
  assert.match(noAlinea.motivo, /no coincide/);
});

test('escenasEstimadas calcula duraciones con palabrasPorSegundo para libre', () => {
  const e = escenasEstimadas([{ nombre: 'A', locucion: 'uno dos tres cuatro cinco seis' }, { nombre: 'B', locucion: 'siete ocho' }], 3);
  assert.equal(e.length, 2);
  assert.deepEqual({ id: e[0].id, numero: e[0].numero, texto: e[0].texto, duracion: e[0].duracion }, { id: 'e1', numero: 1, texto: 'uno dos tres cuatro cinco seis', duracion: 2 });
  assert.ok(e[1].duracion >= 1);
  assert.deepEqual(e[0].palabras, []);
  assert.deepEqual(escenasEstimadas([], 3), []);
  assert.deepEqual(escenasEstimadas(null, 3), []);
});

test('escenasEstimadas usa la duración propia de cada plano y también planifica los planos sin locución', () => {
  const guion = [
    { numero: 1, nombre: 'Gancho', duracionSegundos: 4, locucion: 'cinco palabras en esta frase' },
    { numero: 2, nombre: 'Torre cubierta', duracionSegundos: 4, locucion: '', direccionVisual: 'Plano general de la torre cubierta con andamios.' },
    { numero: 3, nombre: 'Esfera', tiempoInicio: '0:08', tiempoFin: '0:14', locucion: 'dos palabras' },
    { nombre: '', locucion: '' }
  ];
  const e = escenasEstimadas(guion, 2.8);
  assert.deepEqual(e.map((x) => [x.numero, x.duracion]), [[1, 4], [2, 4], [3, 6]]);
  assert.match(e[1].texto, /sin locución/i);
  assert.match(e[1].texto, /torre cubierta con andamios/);
  assert.equal(e[2].texto, 'dos palabras');
});
