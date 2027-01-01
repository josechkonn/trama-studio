import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authorPlan, escenasConPalabras, usaPlan } from '../resources/motor/explicativo/autor.mjs';
import { palabrasDichas } from '../resources/motor/explicativo/plan.mjs';

const manifest = () => ({
  title: 'Memoria', style: 'explicativo-3d', format: 'vertical', fps: 30, sourceSignature: 'f1',
  words: ['Hola', 'La', 'memoria', 'sube', 'mucho'].map((text, i) => ({ text, start: i * 0.5, end: i * 0.5 + 0.4 })),
  scenes: [
    { id: 'p', title: 'Portada', text: 'Hola', duration: 0.5 },
    { id: 'a', title: 'A', text: 'La memoria sube mucho', duration: 2.5, model3d: { type: 'generated', elemento: 'ram' }, fondo: { sombra: true } }
  ]
});
const bueno = { version: 1, escenas: [{ id: 'a', fondo: 'textura/puntos', piezas: [{ id: 'ram', tipo: 'chip' }], acciones: [{ en: 'sube', pieza: 'ram', hace: 'gira' }] }] };
const malo = { version: 1, escenas: [{ id: 'a', fondo: 'textura/puntos', piezas: [{ id: 'ram', tipo: 'dragon' }], acciones: [{ en: 'cohete', pieza: 'ram', hace: 'gira' }] }] };

async function preparar(respuestas, { body, previa } = {}) {
  const dir = previa || await fs.mkdtemp(join(tmpdir(), 'trama-plan-'));
  await fs.mkdir(join(dir, 'src'), { recursive: true });
  const m = manifest(), turnos = [], fotos = [];
  const ruta = join(dir, 'src', 'plan-explicativo.json');
  const hecho = authorPlan({
    dir, manifest: m, body,
    fotografiar: async () => { fotos.push(1); return [{ escena: 'a', segundo: 1, path: '/a.jpg' }]; },
    run: async (t) => {
      turnos.push(t);
      const r = respuestas.shift();
      // The preview compiles the project at any moment: what the scenes import must always be there.
      const escenarios = join(dir, 'src', 'Escenarios.tsx');
      if (existsSync(escenarios) && /plan-explicativo\.json/.test(await fs.readFile(escenarios, 'utf8'))) assert.ok(existsSync(ruta), `sin plan en ${t.etapa}`);
      if (r?.plan) await fs.writeFile(/(\S+plan-explicativo\S*\.json)/.exec(t.prompt)[1], JSON.stringify(r.plan));
      return { chatText: r?.texto || 'PLAN LISTO.' };
    }
  });
  return { dir, m, turnos, fotos, ruta, hecho };
}
const leer = async (r) => JSON.parse(await fs.readFile(r, 'utf8'));

test('a good plan takes one turn plus one look, and leaves the scene, the camera and no floor shadow', async () => {
  const p = await preparar([{ plan: bueno }, {}]);
  await p.hecho;
  assert.deepEqual(p.turnos.map((t) => t.etapa), ['plan', 'mirada']);
  assert.deepEqual(p.turnos[1].images, ['/a.jpg']);
  assert.ok((await leer(join(p.dir, 'camera-plan.json'))).a.moves.length);
  for (const f of ['Escenarios.tsx', 'explicativo/plan.mjs', 'explicativo/escena.tsx', 'explicativo/piezas.tsx']) assert.ok(existsSync(join(p.dir, 'src', f)), f);
  assert.equal(p.m.scenes[1].fondo.sombra, false);
  assert.equal(p.m.scenes[1].fondo.variante, 'puntos');
  // Words are timed from the start of their own scene.
  assert.match(p.turnos[0].prompt, /0\.0 La \| 0\.5 memoria \| 1\.0 sube/);
  // Preparing again without changes asks the AI for nothing.
  const otra = await preparar([], { previa: p.dir });
  await otra.hecho;
  assert.equal(otra.turnos.length, 0);
});

test('all the mistakes go back in a single correction', async () => {
  const p = await preparar([{ plan: malo }, { plan: bueno }, {}]);
  await p.hecho;
  assert.deepEqual(p.turnos.map((t) => t.etapa), ['plan', 'correccion-1', 'mirada']);
  assert.match(p.turnos[1].prompt, /dragon[\s\S]*cohete/);
});

test('a plan that stays wrong stops with its problems instead of rendering', async () => {
  const p = await preparar([{ plan: malo }, { plan: malo }, { plan: malo }]);
  await assert.rejects(p.hecho, /no logró un plan de escenas correcto/);
  assert.equal(p.fotos.length, 0);
});

test('a model that answers with the JSON instead of writing the file also works', async () => {
  const p = await preparar([{ texto: `Aquí está:\n\`\`\`json\n${JSON.stringify(bueno)}\n\`\`\`` }, {}]);
  await p.hecho;
  assert.deepEqual(await leer(p.ruta), bueno);
});

test('the look can improve the plan, but never leaves a broken one', async () => {
  const mejor = structuredClone(bueno); mejor.escenas[0].piezas[0].texto = 'DDR5';
  const a = await preparar([{ plan: bueno }, { plan: mejor }]); await a.hecho;
  assert.deepEqual(await leer(a.ruta), mejor);
  const b = await preparar([{ plan: bueno }, { plan: malo }]); await b.hecho;
  assert.deepEqual(await leer(b.ruta), bueno);
});

test('only new built-in explainers use the plan', async () => {
  const dir = await fs.mkdtemp(join(tmpdir(), 'trama-plan-'));
  const m = manifest();
  assert.equal(usaPlan({ dir, manifest: m }), true);
  assert.equal(usaPlan({ dir, manifest: { ...m, style: 'libre' } }), false);
  assert.equal(usaPlan({ dir, manifest: { ...m, estiloUsuario: { id: 'x' } } }), false);
  assert.equal(usaPlan({ dir, manifest: m, planes: { ok: true } }), false);
  const glb = manifest(); glb.scenes[1].model3d = { type: 'glb', glbPath: 'a.glb' };
  assert.equal(usaPlan({ dir, manifest: glb }), false);
  // A video already authored as code keeps its scenes until they are asked to be redone.
  await fs.mkdir(join(dir, 'visual-audit')); await fs.writeFile(join(dir, 'visual-audit', 'approved.json'), '{}');
  assert.equal(usaPlan({ dir, manifest: m }), false);
  assert.equal(usaPlan({ dir, manifest: m, body: { reauthorVisuals: true } }), true);
});

test('without a transcription the words are placed by their length, in the plan and in the drawing', async () => {
  const [, a] = manifest().scenes;
  const dichas = palabrasDichas(a, []);
  assert.deepEqual(dichas.map((p) => p.text), ['La', 'memoria', 'sube', 'mucho']);
  assert.equal(dichas[0].t, 0);
  assert.ok(dichas.every((p, i) => i === 0 || p.t > dichas[i - 1].t) && dichas.at(-1).t < a.duration);
  const medidas = [{ text: 'La', t: 0.2 }];
  assert.equal(palabrasDichas(a, medidas), medidas);
  const m = { ...manifest(), words: [] };
  assert.deepEqual(escenasConPalabras(m)[0].palabras, dichas);
});
