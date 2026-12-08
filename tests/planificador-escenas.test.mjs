import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { planificarEscenas } from '../resources/motor/plan-escenas/planificador.mjs';

const DIMS = ['encuadre', 'camara', 'luz', 'imagen', 'recursos', 'tecnicaCine', 'tecnicaEdicion'];

function planValido(escena) {
  return {
    version: 1, escena: escena.id, numero: escena.numero, duracion: escena.duracion, intencion: 'Que se sienta tension',
    tomas: [{
      id: `${escena.id}-t1`, inicio: 0, duracion: escena.duracion,
      encuadre: { plano: 'medio', angulo: 'normal', composicion: 'tercios' },
      camara: { movimiento: 'fija' },
      luz: { esquema: 'suave', direccion: 'lateral', temperatura: 'calida', contraste: 'bajo' },
      imagen: 'un escritorio', recursos: [{ tipo: 'stock', descripcion: 'escritorio' }],
      tecnicaCine: 'plano secuencia', tecnicaEdicion: { corte: 'seco', ritmo: 'lento' },
      necesitaPrompt: false
    }]
  };
}

function montar(extra = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-esc-'));
  const dir = path.join(raiz, 'estilo');
  fs.mkdirSync(path.join(dir, 'skills'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'skills/luz.md'), 'regla luz');
  fs.writeFileSync(path.join(dir, 'skills/prompts.md'), 'guia prompts');
  const dirProyecto = path.join(raiz, 'proyecto');
  fs.mkdirSync(dirProyecto);
  const escenas = [1, 2, 3, 4].map((n) => ({
    id: `e${n}`, numero: n, duracion: 4,
    texto: `Texto completo unico de la escena numero ${n} con contenido propio ${'x'.repeat(100)}FIN${n}`,
    palabras: [{ t: 0, palabra: 'hola' }]
  }));
  const estilo = {
    dir, nombre: 'Mi estilo',
    planificacion: { version: 1, activa: true, dimensiones: DIMS, propias: [], tomas: { min: 1, max: 4 },
      reglas: ['skills/luz.md'], prompts: { cuando: 'necesario', guia: 'skills/prompts.md' },
      variacion: { modo: 'fija', variantes: [{ id: 'v1', nombre: 'Uno', descripcion: 'variante uno' }] }, ...extra }
  };
  return { raiz, dir, dirProyecto, escenas, estilo };
}

test('concurrencia nunca supera el limite', async () => {
  const m = montar();
  try {
    let activas = 0, pico = 0;
    const ejecutarIA = async (prompt) => {
      activas++; pico = Math.max(pico, activas);
      await new Promise((r) => setTimeout(r, 15));
      activas--;
      const id = prompt.match(/ESCENA_ID=(\S+)/)[1];
      const e = m.escenas.find((x) => x.id === id);
      return JSON.stringify(planValido(e));
    };
    const r = await planificarEscenas({ escenas: m.escenas, estilo: m.estilo, formato: '9:16', dirProyecto: m.dirProyecto, ejecutarIA, concurrencia: 2 });
    assert.equal(pico, 2);
    assert.equal(r.fallidas.length, 0);
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('prompt: vecinos en una linea, rutas de reglas, sin texto de otras escenas, politica nunca', async () => {
  const m = montar({ prompts: { cuando: 'nunca' } });
  try {
    const prompts = {};
    const ejecutarIA = async (prompt) => {
      const id = prompt.match(/ESCENA_ID=(\S+)/)[1];
      prompts[id] = prompt;
      return '```json\n' + JSON.stringify(planValido(m.escenas.find((x) => x.id === id))) + '\n```';
    };
    await planificarEscenas({ escenas: m.escenas, estilo: m.estilo, campos: { 'variante-plan': 'v1' }, formato: '9:16', dirProyecto: m.dirProyecto, ejecutarIA });
    const p = prompts.e2;
    assert.ok(p.includes('FIN2'));
    assert.ok(!p.includes('FIN1') && !p.includes('FIN3') && !p.includes('FIN4'));
    assert.ok(p.includes('Texto completo unico de la escena numero 1'));
    assert.ok(p.includes('Texto completo unico de la escena numero 3'));
    assert.ok(p.includes(path.join(m.dir, 'skills/luz.md')));
    assert.ok(p.includes('variante uno'));
    assert.ok(p.includes('necesitaPrompt') && /nunca/i.test(p));
    assert.ok(!p.includes('regla luz'));
    assert.ok(fs.existsSync(path.join(m.dirProyecto, 'planes/escena-02.json')));
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('reintento una vez con problemas; luego valido', async () => {
  const m = montar();
  try {
    const llamadas = [];
    const ejecutarIA = async (prompt) => {
      const id = prompt.match(/ESCENA_ID=(\S+)/)[1];
      llamadas.push(prompt);
      if (llamadas.length === 1) return 'no es json';
      return JSON.stringify(planValido(m.escenas.find((x) => x.id === id)));
    };
    const r = await planificarEscenas({ escenas: [m.escenas[0]], estilo: m.estilo, formato: '9:16', dirProyecto: m.dirProyecto, ejecutarIA });
    assert.equal(llamadas.length, 2);
    assert.ok(/problemas/i.test(llamadas[1]));
    assert.equal(r.fallidas.length, 0);
    assert.ok(fs.existsSync(path.join(m.dirProyecto, 'planes/escena-01.json')));
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('invalida dos veces: escena fallida, las demas se escriben, indice marca fallida y va en orden', async () => {
  const m = montar();
  try {
    const eventos = [];
    const ejecutarIA = async (prompt) => {
      const id = prompt.match(/ESCENA_ID=(\S+)/)[1];
      if (id === 'e2') return JSON.stringify({ escena: 'e2' });
      return JSON.stringify(planValido(m.escenas.find((x) => x.id === id)));
    };
    const r = await planificarEscenas({ escenas: m.escenas, estilo: m.estilo, formato: '9:16', dirProyecto: m.dirProyecto, ejecutarIA, onEvento: (e) => eventos.push(e) });
    assert.deepEqual(r.fallidas, [2]);
    assert.ok(!fs.existsSync(path.join(m.dirProyecto, 'planes/escena-02.json')));
    assert.ok(fs.existsSync(path.join(m.dirProyecto, 'planes/escena-03.json')));
    const indice = JSON.parse(fs.readFileSync(path.join(m.dirProyecto, 'planes/indice.json'), 'utf8'));
    assert.deepEqual(indice.escenas.map((e) => e.numero), [1, 2, 3, 4]);
    assert.equal(indice.escenas[1].fallida, true);
    assert.equal(indice.escenas[1].archivo, undefined);
    assert.equal(indice.escenas[0].archivo, 'escena-01.json');
    assert.equal(indice.escenas[0].resumen, 'Que se sienta tension');
    assert.equal(indice.version, 1);
    assert.ok(eventos.some((e) => e.numero === 2 && e.estado === 'fallida' && e.problemas?.length));
    assert.ok(eventos.some((e) => e.numero === 1 && e.estado === 'iniciada'));
    assert.ok(eventos.some((e) => e.numero === 1 && e.estado === 'lista'));
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('cache: reutiliza sin llamar a la IA y cambiar campos la invalida', async () => {
  const m = montar();
  try {
    let n = 0;
    const ejecutarIA = async (prompt) => {
      n++;
      const id = prompt.match(/ESCENA_ID=(\S+)/)[1];
      return JSON.stringify(planValido(m.escenas.find((x) => x.id === id)));
    };
    const base = { escenas: m.escenas, estilo: m.estilo, formato: '9:16', dirProyecto: m.dirProyecto, ejecutarIA };
    await planificarEscenas({ ...base, campos: { a: '1' } });
    assert.equal(n, 4);
    const eventos = [];
    await planificarEscenas({ ...base, campos: { a: '1' }, onEvento: (e) => eventos.push(e) });
    assert.equal(n, 4);
    assert.equal(eventos.filter((e) => e.estado === 'reutilizada').length, 4);
    await planificarEscenas({ ...base, campos: { a: '2' } });
    assert.equal(n, 8);
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('por-video sends previous plans, the prompt guide path is listed, and a style without planificacion uses the defaults', async () => {
  const m = montar({ variacion: { modo: 'por-video', variantes: [] } });
  try {
    const prompts = [];
    const responder = async (prompt) => {
      prompts.push(prompt);
      const id = prompt.match(/ESCENA_ID=(\S+)/)[1];
      return JSON.stringify(planValido(m.escenas.find((x) => x.id === id)));
    };
    await planificarEscenas({ escenas: m.escenas.slice(0, 1), estilo: m.estilo, formato: '9:16', dirProyecto: m.dirProyecto, ejecutarIA: responder, previos: ['video anterior: planos cenitales y luz dura'] });
    assert.match(prompts[0], /planos cenitales y luz dura/);
    assert.ok(prompts[0].includes(path.join(m.dir, 'skills/prompts.md')));

    const fija = montar();
    const vistos = [];
    await planificarEscenas({ escenas: fija.escenas.slice(0, 1), estilo: fija.estilo, formato: '9:16', dirProyecto: fija.dirProyecto, ejecutarIA: async (p) => { vistos.push(p); return responder(p); }, previos: ['no debe aparecer'] });
    assert.equal(vistos[0].includes('no debe aparecer'), false);
    fs.rmSync(fija.raiz, { recursive: true, force: true });

    const sin = montar();
    const r = await planificarEscenas({ escenas: sin.escenas.slice(0, 2), estilo: { dir: sin.dir, nombre: 'Sin config', planificacion: null }, formato: '9:16', dirProyecto: sin.dirProyecto, ejecutarIA: responder });
    assert.deepEqual(r.fallidas, []);
    assert.ok(fs.existsSync(path.join(sin.dirProyecto, 'planes', 'escena-02.json')));
    fs.rmSync(sin.raiz, { recursive: true, force: true });
  } finally {
    fs.rmSync(m.raiz, { recursive: true, force: true });
  }
});
