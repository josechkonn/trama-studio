import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validarPlanEscena } from '../resources/motor/plan-escenas/esquema.mjs';
import { planificarEscenas } from '../resources/motor/plan-escenas/planificador.mjs';
import { seccionPlanEscenas } from '../resources/motor/plan-escenas/integracion.mjs';
import { ACCIONES } from '../resources/motor/tutorial-web/navegador.mjs';

const base = (recurso) => ({
  version: 1, escena: 'e1', numero: 1, duracion: 2, intencion: 'Mostrar la web en vivo',
  tomas: [{
    id: 'e1-t1', inicio: 0, duracion: 2,
    encuadre: { plano: 'medio', angulo: 'normal', composicion: 'tercios' },
    camara: { movimiento: 'fija' },
    luz: { esquema: 'suave', direccion: 'lateral', temperatura: 'calida', contraste: 'bajo' },
    imagen: 'la web', recursos: [recurso], tecnicaCine: 'plano', tecnicaEdicion: { corte: 'seco', ritmo: 'lento' },
    necesitaPrompt: false
  }]
});
const WEB = { url: 'https://example.com', pasos: [{ accion: 'clic', texto: 'Entrar', t: 1 }, { accion: 'desplazar' }] };
const captura = (web) => ({ tipo: 'captura', descripcion: 'la web', ...(web ? { web } : {}) });

test('captura con web valida cuando grabacionesWeb no es no', () => {
  for (const modo of ['ia-decide', 'siempre']) {
    const r = validarPlanEscena(base(captura(WEB)), { grabacionesWeb: modo });
    assert.equal(r.valido, true, r.problemas.join(' | '));
  }
});

test('web se rechaza con grabacionesWeb no (y por defecto), en no-captura, con URL no http o accion desconocida', () => {
  assert.equal(validarPlanEscena(base(captura(WEB)), { grabacionesWeb: 'no' }).valido, false);
  assert.equal(validarPlanEscena(base(captura(WEB))).valido, false);
  const o = { grabacionesWeb: 'siempre' };
  const casos = [
    [{ tipo: 'stock', descripcion: 'x', web: WEB }, /captura/],
    [captura({ ...WEB, url: 'file:///etc/passwd' }), /http/],
    [captura({ url: 'https://a.com', pasos: [{ accion: 'hackear' }] }), /accion/],
    [captura({ url: 'https://a.com', pasos: [] }), /pasos/],
    [captura({ url: 'https://a.com', pasos: [{ accion: 'esperar', t: -1 }] }), /\.t"/]
  ];
  for (const [r, esperado] of casos) {
    const v = validarPlanEscena(base(r), o);
    assert.equal(v.valido, false);
    assert.ok(v.problemas.some((p) => esperado.test(p)), v.problemas.join(' | '));
  }
});

test('regresion: un plan sin web sigue validando como antes', () => {
  assert.equal(validarPlanEscena(base({ tipo: 'captura', descripcion: 'una captura estatica' })).valido, true);
});

test('la lista de acciones del esquema coincide con la del navegador', async () => {
  const { ACCIONES_PASO } = await import('../resources/motor/plan-escenas/esquema.mjs');
  assert.deepEqual(ACCIONES_PASO, ACCIONES);
});

function montar(grabacionesWeb) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-web-'));
  const dir = path.join(raiz, 'estilo');
  fs.mkdirSync(dir);
  const dirProyecto = path.join(raiz, 'proyecto');
  fs.mkdirSync(dirProyecto);
  const escenas = [{ id: 'e1', numero: 1, duracion: 2, texto: 'Mira la web', palabras: [] }];
  const estilo = { dir, nombre: 'Mi estilo', capacidades: { entradas: { grabacionesWeb } }, planificacion: null };
  return { raiz, dirProyecto, escenas, estilo };
}

test('el prompt del planificador lleva la regla de ia-decide y pide el navegador solo si no es no', async () => {
  const resultados = {};
  for (const modo of ['ia-decide', 'siempre', 'no']) {
    const m = montar(modo);
    try {
      let prompt = '', opciones = null;
      const ejecutarIA = async (p, o) => { prompt = p; opciones = o; return JSON.stringify(base({ tipo: 'texto', descripcion: 'titulo' })); };
      await planificarEscenas({ escenas: m.escenas, estilo: m.estilo, formato: 'vertical', dirProyecto: m.dirProyecto, ejecutarIA });
      resultados[modo] = { prompt, opciones };
    } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
  }
  assert.match(resultados['ia-decide'].prompt, /SOLO cuando la escena muestra o explica un sitio/);
  assert.match(resultados['ia-decide'].prompt, /ver_pagina/);
  assert.equal(resultados['ia-decide'].opciones.conNavegador, true);
  assert.match(resultados.siempre.prompt, /toda escena que nombre una web o app/);
  assert.equal(resultados.siempre.opciones.conNavegador, true);
  assert.doesNotMatch(resultados.no.prompt, /ver_pagina|"web"/);
  assert.notEqual(resultados.no.opciones.conNavegador, true);
});

test('con grabacionesWeb no, un plan con web falla la validacion del planificador', async () => {
  const m = montar('no');
  try {
    const ejecutarIA = async () => JSON.stringify(base(captura(WEB)));
    const r = await planificarEscenas({ escenas: m.escenas, estilo: m.estilo, formato: 'vertical', dirProyecto: m.dirProyecto, ejecutarIA });
    assert.deepEqual(r.fallidas, [1]);
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('seccionPlanEscenas indica como colocar los clips web solo cuando existen', () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'sec-web-'));
  try {
    const dirPlanes = path.join(raiz, 'planes');
    assert.doesNotMatch(seccionPlanEscenas(dirPlanes), /recursos\/web/);
    fs.mkdirSync(path.join(raiz, 'recursos', 'web'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'recursos', 'web', 'e1-t1.mp4'), 'x');
    const s = seccionPlanEscenas(dirPlanes);
    assert.match(s, /recursos\/web/);
    assert.match(s, /loop: ?false/);
    assert.match(s, /OffthreadVideo/);
    assert.match(s, /tipo: ?'video'/);
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});
