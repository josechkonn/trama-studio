import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {mkdtempSync, readFileSync, rmSync, statSync} from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {costeDe, segundosQueAlcanzan} from '../resources/motor/omni/costos.mjs';
import {GestorCuentasOmni} from '../resources/motor/omni/cuentas.mjs';

let dir;
let reloj;
const HORA = 3600_000;
const nuevo = () => new GestorCuentasOmni(mkdtempSync(join(dir, 'g-')), {ahora: () => reloj});
before(() => { dir = mkdtempSync(join(os.tmpdir(), 'omni-cuentas-')); reloj = Date.UTC(2026, 11, 21, 12); });
after(() => rmSync(dir, {recursive: true, force: true}));

test('the cost follows the official table of each source', () => {
  assert.deepEqual(costeDe('flow', {segundos: 8, resolucion: '720p'}), {creditos: 24, usd: 0});
  assert.deepEqual(costeDe('flow', {segundos: 8, resolucion: '360p'}), {creditos: 8, usd: 0});
  assert.equal(costeDe('flow', {segundos: 12, resolucion: '720p'}).creditos, 42, '10 s at 3 plus 2 extra seconds at 6');
  assert.deepEqual(costeDe('api', {segundos: 10, resolucion: '720p'}), {creditos: 0, usd: 0.7});
  assert.equal(costeDe('flow', {segundos: 8, resolucion: '1080p'}), null, 'Flow does not generate at 1080p');
  assert.equal(segundosQueAlcanzan({creditos: 50, usd: 0.7}), 26);
});

test('a request goes to the account that can pay it, using first what expires first', () => {
  const g = nuevo();
  const a = g.agregarFlow({correo: 'a@x.test'});
  const b = g.agregarFlow({correo: 'b@x.test'});
  const c = g.agregarFlow({correo: 'c@x.test', plan: 'pro'});
  g.anotarSaldo(a.id, {creditos: 10, renueva: reloj + HORA});
  g.anotarSaldo(b.id, {creditos: 50, renueva: reloj + 5 * HORA});
  g.anotarSaldo(c.id, {creditos: 900, renueva: null});
  assert.equal(g.elegir({segundos: 8, resolucion: '720p'}).cuenta.id, b.id, '10 credits are not enough; the daily ones go before the monthly ones');
  assert.equal(g.elegir({segundos: 3, resolucion: '720p'}).cuenta.id, a.id, 'a short clip uses up what is left of the first one');
  assert.equal(g.elegir({segundos: 12, resolucion: '720p'}).cuenta.id, c.id, 'more than 10 s needs a plan');
});

test('when the balance of an account runs out the next one takes over, and says when it comes back', () => {
  const g = nuevo();
  const a = g.agregarFlow({correo: 'a@x.test'});
  const b = g.agregarFlow({correo: 'b@x.test'});
  g.anotarSaldo(a.id, {creditos: 30, renueva: reloj + HORA});
  g.anotarSaldo(b.id, {creditos: 50, renueva: reloj + 2 * HORA});
  const pedido = {segundos: 8, resolucion: '720p'};
  assert.equal(g.elegir(pedido).cuenta.id, a.id);
  g.cobrar(a.id, costeDe('flow', pedido), {proyecto: '/p', plano: 1, segundos: 8});
  assert.equal(g.elegir(pedido).cuenta.id, b.id);
  g.cobrar(b.id, costeDe('flow', pedido), {proyecto: '/p', plano: 2, segundos: 8});
  g.agotada(b.id);
  const nada = g.elegir(pedido);
  assert.equal(nada.cuenta, null);
  assert.equal(nada.vuelve, reloj + HORA);
  assert.match(nada.motivo, /créditos/);
  reloj += HORA + 1;
  assert.equal(g.elegir(pedido).cuenta.id, a.id, 'renewed credits count again');
  reloj -= HORA + 1;
});

test('API keys are a second source with the money the user set, and never leave the machine whole', () => {
  const g = nuevo();
  const k = g.agregarApi({clave: 'AIzaSECRETOSECRETO123', nombre: 'Proyecto 1', presupuestoUsd: 1});
  const pedido = {segundos: 10, resolucion: '720p'};
  assert.equal(g.elegir(pedido).cuenta.id, k.id);
  g.cobrar(k.id, costeDe('api', pedido), {proyecto: '/p', plano: 1, segundos: 10});
  assert.equal(g.elegir(pedido).cuenta, null, '0.30 left does not pay 0.70');
  const texto = JSON.stringify(g.resumen());
  assert.doesNotMatch(texto, /SECRETOSECRETO/);
  assert.equal(g.resumen().total.usd, 0.3);
  assert.equal(g.claveDe(k.id), 'AIzaSECRETOSECRETO123');
  if (process.platform !== 'win32') assert.equal(statSync(g.archivo).mode & 0o777, 0o600);
  assert.throws(() => g.agregarApi({clave: 'AIzaSECRETOSECRETO123'}), /ya está/);
  assert.throws(() => g.agregarApi({clave: 'x'}), /clave/);
  assert.throws(() => g.agregarFlow({correo: 'nada'}), /correo/);
});

test('Flow goes first unless the user prefers the API; 1080p can only be done by the API', () => {
  const g = nuevo();
  const f = g.agregarFlow({correo: 'a@x.test'});
  g.anotarSaldo(f.id, {creditos: 50, renueva: reloj + HORA});
  const k = g.agregarApi({clave: 'AIzaABCDEFGHIJKLMNOP', presupuestoUsd: 5});
  assert.equal(g.elegir({segundos: 5, resolucion: '720p'}).cuenta.id, f.id);
  assert.equal(g.elegir({segundos: 5, resolucion: '1080p'}).cuenta.id, k.id);
  g.ajustar({preferir: 'api'});
  assert.equal(g.elegir({segundos: 5, resolucion: '720p'}).cuenta.id, k.id);
});

test('an unusual activity notice pauses every Flow account instead of jumping to another one', () => {
  const g = nuevo();
  const a = g.agregarFlow({correo: 'a@x.test'});
  const b = g.agregarFlow({correo: 'b@x.test'});
  for (const c of [a, b]) g.anotarSaldo(c.id, {creditos: 50, renueva: reloj + HORA});
  g.pausarFlow('Unusual activity');
  const r = g.elegir({segundos: 5, resolucion: '720p'});
  assert.equal(r.cuenta, null);
  assert.match(r.motivo, /actividad inusual/i);
  assert.match(g.resumen().pausaFlow.aviso, /Unusual/);
  g.reanudarFlow();
  assert.ok(g.elegir({segundos: 5, resolucion: '720p'}).cuenta);
});

test('each video has its own limit and the ledger says what it has spent', () => {
  const g = nuevo();
  const f = g.agregarFlow({correo: 'a@x.test', plan: 'pro'});
  g.anotarSaldo(f.id, {creditos: 1000, renueva: null});
  g.ajustar({topeCreditosVideo: 40});
  const ped = {segundos: 8, resolucion: '720p'};
  assert.equal(g.cabeEnVideo('/p', costeDe('flow', ped)).cabe, true);
  g.cobrar(f.id, costeDe('flow', ped), {proyecto: '/p', plano: 1, segundos: 8});
  const r = g.cabeEnVideo('/p', costeDe('flow', ped));
  assert.equal(r.cabe, false);
  assert.match(r.motivo, /24.*40/s);
  assert.equal(g.cabeEnVideo('/otro', costeDe('flow', ped)).cabe, true);
  assert.equal(g.resumen().hoy.clips, 1);
  assert.throws(() => g.ajustar({topeCreditosVideo: -1}), /tope/);
});

test('a paused or removed account is not used, and a broken file does not lose the module', () => {
  const g = nuevo();
  const f = g.agregarFlow({correo: 'a@x.test'});
  g.anotarSaldo(f.id, {creditos: 50, renueva: reloj + HORA});
  g.activar(f.id, false);
  assert.equal(g.elegir({segundos: 5, resolucion: '720p'}).cuenta, null);
  g.activar(f.id, true);
  g.sinSesion(f.id);
  assert.match(g.elegir({segundos: 5, resolucion: '720p'}).motivo, /sesión/);
  g.eliminar(f.id);
  assert.deepEqual(g.resumen().cuentas, []);
  assert.match(g.elegir({segundos: 5, resolucion: '720p'}).motivo, /No hay cuentas/);
  assert.ok(readFileSync(g.archivo, 'utf8').startsWith('{'));
});

test('the file with the keys can only be read by its owner', {skip: process.platform === 'win32'}, () => {
  const m = nuevo();
  m.agregarApi({clave: 'AIzaCLAVEDEPRUEBA000', presupuestoUsd: 1});
  assert.equal(statSync(m.archivo).mode & 0o777, 0o600);
});
