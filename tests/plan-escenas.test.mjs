import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DIMENSIONES_BASE,
  PLANIFICACION_POR_DEFECTO,
  validarPlanEscena,
  validarPlanificacion
} from '../resources/motor/plan-escenas/esquema.mjs';

const toma = (extra = {}) => ({
  id: 'e1-t1',
  inicio: 0,
  duracion: 2,
  encuadre: { plano: 'plano medio', angulo: 'frontal', composicion: 'regla de tercios' },
  camara: { movimiento: 'travelling lento' },
  luz: { esquema: 'clave baja', direccion: 'lateral', temperatura: 'cálida', contraste: 'alto' },
  imagen: 'Una mano abre la caja sobre la mesa.',
  recursos: [{ tipo: 'generado', descripcion: 'caja de madera antigua' }],
  tecnicaCine: 'inserto',
  tecnicaEdicion: { corte: 'corte seco', ritmo: 'rápido' },
  necesitaPrompt: true,
  prompt: { tipo: 'imagen', texto: 'Close-up of a hand opening an old wooden box, low-key light' },
  ...extra
});

const plan = (tomas = [toma(), toma({ id: 'e1-t2', inicio: 2, duracion: 2, necesitaPrompt: false, prompt: undefined })]) => ({
  version: 1, escena: 'e1', numero: 1, duracion: 4, intencion: 'Generar intriga sobre el contenido.', tomas
});

test('validarPlanEscena accepts a complete plan whose takes cover the scene in order', () => {
  const r = validarPlanEscena(plan());
  assert.equal(r.valido, true, r.problemas.join(' | '));
  assert.equal(r.plan.tomas.length, 2);
  assert.equal('prompt' in r.plan.tomas[1], false);
});

test('validarPlanEscena rejects every broken rule', () => {
  const casos = [
    [{ ...plan(), intencion: '' }, /intencion/],
    [{ ...plan(), tomas: [] }, /tomas/],
    [plan([toma({ luz: undefined })]), /luz/],
    [plan([toma({ necesitaPrompt: true, prompt: undefined })]), /prompt/],
    [plan([toma({ prompt: { tipo: 'audio', texto: 'x' } })]), /prompt\.tipo/],
    [plan([toma(), toma({ id: 'e1-t2', inicio: 3, duracion: 1, necesitaPrompt: false, prompt: undefined })]), /orden|hueco|cubr/],
    [plan([toma({ duracion: 1 })]), /cubr/],
    [plan([toma({ recursos: [{ tipo: 'holograma', descripcion: 'x' }] })]), /recursos/],
    [plan([toma(), toma({ id: 'e1-t1', inicio: 2, duracion: 2 })]), /repetid/],
    ['nada', /objeto/]
  ];
  for (const [obj, re] of casos) {
    const r = validarPlanEscena(obj);
    assert.equal(r.valido, false, `debería fallar: ${JSON.stringify(obj).slice(0, 80)}`);
    assert.ok(r.problemas.some((p) => re.test(p)), r.problemas.join(' | '));
  }
});

test('validarPlanEscena only requires the dimensions the style enables and checks its own ones', () => {
  const dims = { dimensiones: ['encuadre', 'imagen'], propias: [{ id: 'paleta', descripcion: 'colores' }] };
  const minima = {
    version: 1, escena: 'e1', numero: 1, duracion: 2, intencion: 'x',
    tomas: [{ id: 'e1-t1', inicio: 0, duracion: 2, encuadre: { plano: 'general', angulo: 'cenital', composicion: 'centrada' }, imagen: 'mar', extra: { paleta: 'azules' }, necesitaPrompt: false }]
  };
  assert.equal(validarPlanEscena(minima, dims).valido, true, validarPlanEscena(minima, dims).problemas.join(' | '));
  const sinPropia = structuredClone(minima);
  delete sinPropia.tomas[0].extra;
  assert.match(validarPlanEscena(sinPropia, dims).problemas.join(' '), /paleta/);
  const conAjena = structuredClone(minima);
  conAjena.tomas[0].luz = { esquema: 'x', direccion: 'x', temperatura: 'x', contraste: 'x' };
  assert.match(validarPlanEscena(conAjena, dims).problemas.join(' '), /luz/);
});

test('validarPlanificacion fills defaults and rejects broken configs', () => {
  const vacia = validarPlanificacion({}, { archivos: [] });
  assert.equal(vacia.valido, true);
  assert.deepEqual(vacia.planificacion, PLANIFICACION_POR_DEFECTO);
  assert.deepEqual(PLANIFICACION_POR_DEFECTO.dimensiones, DIMENSIONES_BASE);

  const buena = validarPlanificacion({
    dimensiones: ['encuadre', 'luz'], propias: [{ id: 'paleta', descripcion: 'colores dominantes' }],
    tomas: { min: 2, max: 4 }, reglas: ['skills/luz.md'], prompts: { cuando: 'siempre', guia: 'skills/prompts.md' },
    variacion: { modo: 'por-video', variantes: [{ id: 'noche', nombre: 'Noche', descripcion: 'nocturno' }] }
  }, { archivos: ['skills/luz.md', 'skills/prompts.md'] });
  assert.equal(buena.valido, true, buena.problemas.join(' | '));
  assert.equal(buena.planificacion.activa, true);

  const casos = [
    [{ dimensiones: ['olor'] }, /dimensiones/],
    [{ tomas: { min: 5, max: 2 } }, /tomas/],
    [{ reglas: ['skills/no-existe.md'] }, /no-existe/],
    [{ prompts: { cuando: 'aveces' } }, /prompts\.cuando/],
    [{ variacion: { modo: 'loca' } }, /variacion\.modo/],
    [{ propias: [{ id: 'luz', descripcion: 'x' }] }, /propias/],
    [{ inventado: 1 }, /inventado/],
    ['nada', /objeto/]
  ];
  for (const [obj, re] of casos) {
    const r = validarPlanificacion(obj, { archivos: [] });
    assert.equal(r.valido, false, JSON.stringify(obj));
    assert.ok(r.problemas.some((p) => re.test(p)), r.problemas.join(' | '));
  }
});
