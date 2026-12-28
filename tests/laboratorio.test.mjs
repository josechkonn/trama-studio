import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bloqueDecisionesParaPrompt, cambiarEstadoDecision, guardarDecision, listarDecisiones } from '../resources/motor/laboratorio/decisiones.mjs';
import {
  agregarAlVault, ASESORES, correrCouncil, crearConversacion, eliminarItemVault, leerConversacion, leerVault,
  normalizarDecision, normalizarDemos, carpetaVault
} from '../resources/motor/laboratorio/laboratorio.mjs';
import { rendimientoPorProduccion, rendimientoPorVoz } from '../resources/motor/laboratorio/rutas.mjs';
import { construirContextoMemoriaCompacto, construirMapaBoveda } from '../resources/motor/memoria-vault.mjs';
import { buildCreadorRecomendacionPrompt } from '../resources/motor/creador/prompt.mjs';

const ws = () => mkdtempSync(join(tmpdir(), 'trama-lab-'));
// Never the accounts of whoever runs the tests: their active one would decide whose decisions are read.
process.env.TRAMA_CREADOR_DIR = ws();

test('una decisión queda como nota .md enlazada a su ámbito y entra en el grafo', () => {
  const root = ws();
  const d = guardarDecision(root, { titulo: 'Bity solo fuera del gancho', regla: 'No usar la voz Bity en los 3 primeros segundos.', porque: 'Los videos con Bity retienen menos.', ambito: 'voz', estilos: ['video-propio'], evidencia: ['mediana 1.200 vs 4.800'] });
  assert.equal(d.estado, 'vigente');
  assert.equal(d.ambito, 'voz');
  const md = readFileSync(join(root, 'memoria-vault', 'Decisiones', d.archivo), 'utf8');
  assert.match(md, /\[\[ambito-voz\]\]/);
  assert.ok(existsSync(join(root, 'memoria-vault', 'Decisiones', 'ambito-voz.md')));
  const mapa = construirMapaBoveda({ workspaceRoot: root });
  const nota = mapa.notas.find((n) => n.path === `Decisiones/${d.archivo}`);
  assert.ok(nota, 'la decisión aparece en la bóveda');
  assert.ok(nota.forelinks.some((f) => /ambito-voz/.test(f.path || f)), 'enlaza al hub del ámbito');
});

test('las decisiones vigentes entran al prompt de producción según el estilo, las retiradas no', () => {
  const root = ws();
  const a = guardarDecision(root, { titulo: 'Voz', regla: 'Usar la voz Fola en los ganchos.', ambito: 'voz', estilos: ['video-propio'] });
  guardarDecision(root, { titulo: 'Duración', regla: 'Videos de menos de 40 s.', ambito: 'formato' });
  assert.match(bloqueDecisionesParaPrompt(root, 'video-propio'), /Fola/);
  assert.doesNotMatch(bloqueDecisionesParaPrompt(root, 'cartoon-3d'), /Fola/);
  assert.match(bloqueDecisionesParaPrompt(root, 'cartoon-3d'), /40 s/);
  const ctx = construirContextoMemoriaCompacto({ tema: 'nuevo video', estilo: 'video-propio', workspaceRoot: root });
  assert.match(ctx.texto, /OBLIGATORIAS/);
  assert.match(ctx.texto, /Fola/);
  cambiarEstadoDecision(root, a.archivo, 'retirada');
  assert.doesNotMatch(bloqueDecisionesParaPrompt(root, 'video-propio'), /Fola/);
  assert.equal(listarDecisiones(root)[0].estado, 'vigente');
});

test('el council corre 5 asesores, revisión anónima y veredicto; tolera un asesor caído', async () => {
  const llamadas = [];
  const preguntar = async (prompt, etiqueta) => {
    llamadas.push(etiqueta);
    if (etiqueta === 'asesor-expansionista') throw new Error('cuota');
    if (etiqueta.startsWith('asesor-')) return `Opinión de ${etiqueta}`;
    if (etiqueta.startsWith('revisor-')) { assert.doesNotMatch(prompt, /El Contrario/); return 'A es la mejor.'; }
    assert.match(prompt, /El Contrario/);
    return '```json\n{"recomendacion":"Cambia la voz en el gancho","primer_paso":"Graba el gancho con Fola","decision":{"titulo":"x","regla":"y","ambito":"voz"}}\n```';
  };
  const extraerJson = (t) => JSON.parse(t.replace(/```json|```/g, ''));
  const eventos = [];
  const r = await correrCouncil({ preguntaEnmarcada: '¿Bity sirve?', preguntar, extraerJson, onEvento: (e) => eventos.push(e.fase) });
  assert.equal(r.asesores.length, 4);
  assert.equal(r.revisiones.length, 4);
  assert.equal(r.fallidos.length, 1);
  assert.equal(r.veredicto.primer_paso, 'Graba el gancho con Fola');
  assert.equal(llamadas.filter((l) => l === 'presidente').length, 1);
  assert.deepEqual([...new Set(eventos)], ['asesores', 'asesor', 'revision', 'revisiones', 'presidente']);
  assert.equal(ASESORES.length, 5);
});

test('el council se rinde si responden menos de 3 asesores', async () => {
  const preguntar = async (_p, e) => { if (e.startsWith('asesor-') && !/contrario|ejecutor/.test(e)) throw new Error('x'); return 'ok'; };
  await assert.rejects(correrCouncil({ preguntaEnmarcada: 'q', preguntar, extraerJson: () => null }), /al menos 3/);
});

test('conversaciones y vault se guardan en el espacio de trabajo y borrar un item borra su archivo', () => {
  const root = ws();
  const c = crearConversacion(root);
  assert.equal(leerConversacion(root, c.id).titulo, 'Nueva evaluación');
  assert.equal(leerConversacion(root, '../../etc/passwd'), null);
  const archivo = join(carpetaVault(root, 'voz'), 'x.wav');
  writeFileSync(archivo, 'x');
  const it = agregarAlVault(root, { tipo: 'voz', titulo: 'Muestra', archivo });
  assert.equal(leerVault(root).length, 1);
  eliminarItemVault(root, it.id);
  assert.equal(leerVault(root).length, 0);
  assert.equal(existsSync(archivo), false);
});

test('normaliza demos y decisiones que propone la IA', () => {
  const demos = normalizarDemos([{ tipo: 'voz', texto: 'hola', voz: 'Bity', velocidad: 9 }, { tipo: 'nada' }, { tipo: 'video', escenas: [{ prompt: 'a' }, {}] }]);
  assert.equal(demos.length, 2);
  assert.equal(demos[0].velocidad, 1.5);
  assert.equal(demos[1].escenas.length, 1);
  assert.equal(normalizarDecision({ titulo: 'x' }), null);
  assert.equal(normalizarDecision({ titulo: 'x', regla: 'y', ambito: 'inventado' }).ambito, 'guion');
});

test('cruza producciones de TRAMA con vistas de TikTok y agrupa por voz', () => {
  const root = ws();
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'trama-proyectos.json'), JSON.stringify({ proyectos: [
    { titulo: 'Los centros de datos beben agua', vozSeleccionada: 'Bity', estilo: 'video-propio' },
    { titulo: 'Agentes que programan solos hoy', vozSeleccionada: 'Fola', estilo: 'flujo' },
    { titulo: 'Sin publicar', vozSeleccionada: 'Bity' }
  ] }));
  const filas = rendimientoPorProduccion(root, [
    { titulo: 'Los centros de datos beben agua 💧', vistas: 1000 },
    { titulo: 'agentes que programan solos hoy #ia', vistas: 9000 }
  ]);
  assert.equal(filas[0].vistas, 1000);
  assert.equal(filas[2].vistas, undefined);
  assert.deepEqual(rendimientoPorVoz(filas).map((x) => x.voz), ['Fola', 'Bity']);
});

test('el prompt de recomendación del Modo Creador incluye las decisiones vigentes del Laboratorio con fecha y criterio de evolución', () => {
  const root = ws();
  guardarDecision(root, {
    titulo: 'Protocolo 25s',
    regla: 'Limitar duración a 22-28 s y usar lista-rapida sobre herramientas gratuitas de IA.',
    ambito: 'formato'
  });
  const ctx = construirContextoMemoriaCompacto({ tema: 'video nuevo', estilo: 'motion-flujo', workspaceRoot: root });
  assert.match(ctx.texto, /desde \d{4}-\d{2}-\d{2}/);
  const prompt = buildCreadorRecomendacionPrompt({
    instrucciones: 'inst',
    topic: 'video siguiendo la decisión del laboratorio',
    style: 'motion-flujo',
    format: 'vertical',
    durationSeconds: 30,
    estadoCreador: {},
    memoriaContexto: ctx.texto
  });
  assert.match(prompt, /Decisiones del creador \(Laboratorio\)/);
  assert.match(prompt, /22-28 s/);
  assert.match(prompt, /CUÁNDO DESCARTAR O EVOLUCIONAR UNA DECISIÓN DEL LABORATORIO/);
});
