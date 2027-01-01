import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import {basename, join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {GestorCuentasOmni} from '../resources/motor/omni/cuentas.mjs';
import {ErrorOmni} from '../resources/motor/omni/errores.mjs';
import {ColaOmni} from '../resources/motor/omni/trabajos.mjs';
import {asignarMaterial, materialDeIndice} from '../resources/motor/montaje-material/plan.mjs';
import {ffmpegBin} from '../resources/motor/medicion.mjs';
import {probar} from '../resources/motor/ffmpeg.mjs';

const exec = promisify(execFile);
const ff = (...a) => exec(ffmpegBin(), ['-v', 'error', '-y', ...a]);
const HORA = 3600_000;
let raiz, clip, muda;
before(async () => {
  raiz = mkdtempSync(join(os.tmpdir(), 'omni-cola-'));
  clip = join(raiz, 'clip.mp4'); muda = join(raiz, 'muda.mp4');
  await ff('-f', 'lavfi', '-i', 'color=c=red:s=90x160:d=8:r=25', '-f', 'lavfi', '-i', 'sine=f=440:d=8', '-shortest', '-pix_fmt', 'yuv420p', clip);
  await ff('-f', 'lavfi', '-i', 'color=c=blue:s=90x160:d=4:r=25', '-pix_fmt', 'yuv420p', muda);
});
after(() => rmSync(raiz, {recursive: true, force: true}));

// A fresh project + pool. `flow` and `api` are what each source does when asked.
function montar({flow, api, cuentasFlow = 1, claves = 0, creditos = 50, modelo = 'Omni 1.2 Flash'} = {}) {
  const base = mkdtempSync(join(raiz, 'p-'));
  const proyecto = join(base, 'proyecto');
  mkdirSync(join(proyecto, 'material'), {recursive: true});
  copyFileSync(clip, join(proyecto, 'material', 'T04_a.mp4'));
  const cuentas = new GestorCuentasOmni(join(base, 'app'));
  cuentas.ajustar({modelo});
  const ids = [];
  for (let i = 0; i < cuentasFlow; i++) { const c = cuentas.agregarFlow({correo: `c${i}@x.test`}); cuentas.anotarSaldo(c.id, {creditos, renueva: Date.now() + (i + 1) * HORA}); ids.push(c.id); }
  for (let i = 0; i < claves; i++) ids.push(cuentas.agregarApi({clave: `AIzaCLAVEDEPRUEBA${i}000`, presupuestoUsd: 10}).id);
  const usadas = [];
  const cola = new ColaOmni({
    cuentas, carpeta: join(base, 'app'),
    flow: {generar: async (c, p, o) => { usadas.push(c.correo); return flow ? flow(c, p, o) : (copyFileSync(muda, o.destino), {creditos: p.topeCreditos, saldo: null}); }},
    api: async (o) => { usadas.push('api'); return api ? api(o) : (copyFileSync(muda, o.destino), {usd: 0.3}); }
  });
  return {proyecto, cuentas, cola, ids, usadas};
}
const fin = (cola, t) => cola.esperar(t.id, 20_000);

test('an impossible shot becomes G<shot>.mp4 in the material, with its row, its frames and its cost', async () => {
  const {proyecto, cuentas, cola} = montar();
  const t = await fin(cola, cola.pedir({proyecto, tarea: 'generar', plano: 4, prompt: 'A city under water', segundos: 4.2}));
  assert.equal(t.estado, 'lista', t.error);
  assert.equal(t.archivo, 'material/G04.mp4');
  assert.equal(t.coste.creditos, 15, 'rounded up to 5 seconds');
  assert.ok(existsSync(join(proyecto, t.hoja)));
  assert.match(readFileSync(join(proyecto, 'material', 'indice.md'), 'utf8'), /\| G04\.mp4 \| plano IA \| G04 \| 4 \|/);
  assert.equal(cuentas.resumen().total.creditos, 35);
  const otra = await fin(cola, cola.pedir({proyecto, tarea: 'generar', plano: 4, prompt: 'Otra versión', segundos: 3}));
  assert.equal(otra.archivo, 'material/G04.mp4');
  assert.ok(readdirSync(join(proyecto, 'material', 'omni')).some((f) => /^G04_v1\.mp4$/.test(f)), 'the previous version was paid: it is kept');
});

test('a retouched take goes to a new file with its real voice, and the montage prefers it over the original', async () => {
  const {proyecto, cola} = montar();
  const original = readFileSync(join(proyecto, 'material', 'T04_a.mp4'));
  writeFileSync(join(proyecto, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T04_a.mp4 | rodaje | T04 | 7 | — |\n');
  const t = await fin(cola, cola.pedir({proyecto, tarea: 'retocar', video: 'material/T04_a.mp4', desde: 2, hasta: 6, plano: 7, prompt: 'Remove the cable on the wall'}));
  assert.equal(t.estado, 'lista', t.error);
  assert.equal(t.archivo, 'material/T04_a_omni.mp4');
  assert.deepEqual(readFileSync(join(proyecto, 'material', 'T04_a.mp4')), original);
  const pistas = probar(join(proyecto, t.archivo)).streams.map((s) => s.codec_type);
  assert.deepEqual(pistas.sort(), ['audio', 'video'], 'Omni gave a silent clip; the voice of the take is back');
  assert.ok(Math.abs(Number(probar(join(proyecto, t.archivo)).format.duration) - 4) < 0.2);
  const material = materialDeIndice(readFileSync(join(proyecto, 'material', 'indice.md'), 'utf8'));
  assert.equal(material.length, 2);
  const {asignados} = asignarMaterial([{numero: 7, fuente: 'rodaje-persona'}], material, () => true);
  assert.equal(asignados[0].archivo, 'T04_a_omni.mp4');
});

test('a retouch takes the images of the look to the source, and checks them before spending', async () => {
  let recibido;
  const {proyecto, cola} = montar({flow: (c, p, o) => { recibido = p; copyFileSync(muda, o.destino); return {creditos: p.topeCreditos, saldo: null}; }});
  mkdirSync(join(proyecto, 'recursos'));
  writeFileSync(join(proyecto, 'recursos', 'look.png'), 'PNG');
  const retoque = {proyecto, tarea: 'retocar', video: 'material/T04_a.mp4', desde: 0, hasta: 4, prompt: 'Follow the guide'};
  assert.throws(() => cola.pedir({...retoque, referencias: Array(4).fill('recursos/look.png')}), /Como mucho 3/);
  assert.throws(() => cola.pedir({...retoque, referencias: ['material/T04_a.mp4']}), /no es una imagen/);
  const t = await fin(cola, cola.pedir({...retoque, referencias: ['recursos/look.png']}));
  assert.equal(t.estado, 'lista', t.error);
  assert.deepEqual(recibido.referencias.map((r) => basename(r)), ['look.png']);
  assert.match(basename(recibido.video), /^T04_a/);
});

test('retouching a piece of a take that covers several shots asks which one it is for', async () => {
  const {proyecto, cola} = montar();
  writeFileSync(join(proyecto, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T04_a.mp4 | rodaje | T04 | 7, 9 | — |\n');
  const retoque = {proyecto, tarea: 'retocar', video: 'material/T04_a.mp4', desde: 0, hasta: 4, prompt: 'x'};
  assert.throws(() => cola.pedir(retoque), /planos 7, 9.*«plano»/);
  const t = await fin(cola, cola.pedir({...retoque, plano: 9}));
  assert.equal(t.archivo, 'material/T04_a_omni_p09.mp4');
  const {asignados} = asignarMaterial([{numero: 7, fuente: 'rodaje-persona'}, {numero: 9, fuente: 'rodaje-persona'}], materialDeIndice(readFileSync(join(proyecto, 'material', 'indice.md'), 'utf8')), () => true);
  assert.deepEqual(asignados.map((a) => a.archivo), ['T04_a.mp4', 'T04_a_omni_p09.mp4']);
});

test('when an account runs out of balance the same clip goes on with the next one by itself', async () => {
  const {proyecto, cola, cuentas, ids, usadas} = montar({
    cuentasFlow: 3,
    flow: (c, p, o) => { if (c.correo === 'c0@x.test') throw new ErrorOmni('saldo', 'sin créditos'); if (c.correo === 'c1@x.test') throw new ErrorOmni('sesion', 'cerrada'); copyFileSync(muda, o.destino); return {creditos: p.topeCreditos}; }
  });
  const t = await fin(cola, cola.pedir({proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4}));
  assert.equal(t.estado, 'lista', t.error);
  assert.deepEqual(usadas, ['c0@x.test', 'c1@x.test', 'c2@x.test']);
  assert.equal(t.cuenta, 'c2@x.test');
  const estado = Object.fromEntries(cuentas.resumen().cuentas.map((c) => [c.id, c]));
  assert.equal(estado[ids[0]].descansa.motivo, 'saldo');
  assert.equal(estado[ids[1]].sesion, 'cerrada');
});

test('an unusual activity notice or a request to slow down never jumps to another Flow account; the official API can go on', async () => {
  for (const motivo of ['inusual', 'limite', 'interfaz']) {
    const flow = () => { throw new ErrorOmni(motivo, 'aviso de Flow', {hasta: Date.now() + HORA}); };
    const solo = montar({cuentasFlow: 3, flow});
    const t = await fin(solo.cola, solo.cola.pedir({proyecto: solo.proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4}));
    assert.equal(t.estado, 'error');
    assert.match(t.error, /aviso de Flow/);
    assert.equal(solo.usadas.length, 1, motivo);
    assert.equal(Boolean(solo.cuentas.resumen().pausaFlow), motivo === 'inusual');
    const conApi = montar({cuentasFlow: 2, claves: 1, flow});
    const u = await fin(conApi.cola, conApi.cola.pedir({proyecto: conApi.proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4}));
    assert.equal(u.estado, 'lista', u.error);
    assert.deepEqual(conApi.usadas, ['c0@x.test', 'api']);
  }
});

test('a rejected or possibly charged clip is never asked again by itself', async () => {
  for (const motivo of ['rechazo', 'incierto', 'pedido']) {
    const m = montar({cuentasFlow: 2, claves: 1, flow: () => { throw new ErrorOmni(motivo, 'no'); }});
    const t = await fin(m.cola, m.cola.pedir({proyecto: m.proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4}));
    assert.equal(t.estado, 'error');
    assert.equal(t.motivo, motivo);
    assert.equal(m.usadas.length, 1);
    assert.equal(m.cuentas.gastadoEn(m.proyecto).creditos, motivo === 'incierto' ? 12 : 0, 'an uncertain clip counts against the limit of the video');
  }
});

test('the limit of the video counts what is already on its way', async () => {
  const {proyecto, cola, cuentas} = montar({cuentasFlow: 2});
  cuentas.ajustar({topeCreditosVideo: 20});
  const a = cola.pedir({proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4});
  assert.throws(() => cola.pedir({proyecto, tarea: 'generar', plano: 2, prompt: 'x', segundos: 4}), /tope por video es 20/);
  await fin(cola, a);
});

test('only files of the project are sent to Google, and the request is checked before spending', () => {
  const {proyecto, cola} = montar();
  const fuera = join(raiz, 'privado.png'); writeFileSync(fuera, 'x');
  // Windows only lets an administrator link files.
  const enlaza = (() => { try { symlinkSync(fuera, join(proyecto, 'enlace.png')); return true; } catch (e) { if (process.platform !== 'win32') throw e; return false; } })();
  const pedir = (o) => () => cola.pedir({proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4, ...o});
  assert.throws(pedir({primerCuadro: fuera}), /dentro del proyecto/);
  assert.throws(pedir({primerCuadro: '../../privado.png'}), /dentro del proyecto/);
  if (enlaza) assert.throws(pedir({referencias: ['enlace.png']}), /dentro del proyecto/);
  assert.throws(pedir({prompt: ' '}), /prompt/);
  assert.throws(pedir({segundos: 40}), /3 a 15/);
  assert.throws(pedir({plano: undefined}), /plano|nombre/);
  assert.throws(pedir({plano: undefined, nombre: '../x'}), /nombre/);
  assert.throws(pedir({tarea: 'retocar', video: 'material/T04_a.mp4', desde: 1, hasta: 2}), /3 a 15/);
  assert.throws(pedir({tarea: 'retocar', video: 'material/no.mp4'}), /No existe/);
  assert.equal(cola.listar(proyecto).length, 0);
});

test('without accounts it says what to do, and a restart does not leave clips "generating" forever', async () => {
  const {proyecto, cola} = montar({cuentasFlow: 0});
  assert.throws(() => cola.pedir({proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4}), /Opciones → Google Flow/);
  const m = montar({flow: () => new Promise(() => {})});
  const t = m.cola.pedir({proyecto: m.proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4});
  await new Promise((r) => setTimeout(r, 50));
  const reabierta = new ColaOmni({cuentas: m.cuentas, carpeta: join(m.proyecto, '..', 'app'), flow: {}, api: async () => {}});
  assert.equal(reabierta.trabajo(t.id).estado, 'error');
  assert.match(reabierta.trabajo(t.id).error, /se cerró/);
  // Waiting for the user to answer a notice of Flow, nothing had been sent yet.
  const n = montar({flow: (_c, _p, {alAvanzar}) => { alAvanzar('permiso'); return new Promise(() => {}); }});
  const u = n.cola.pedir({proyecto: n.proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4});
  await new Promise((r) => setTimeout(r, 50));
  const vuelta = new ColaOmni({cuentas: n.cuentas, carpeta: join(n.proyecto, '..', 'app'), flow: {}, api: async () => {}});
  assert.match(vuelta.trabajo(u.id).error, /No se gastó nada/);
  assert.equal(n.cuentas.gastadoEn(n.proyecto).creditos, 0);
});

const pide = (m, o) => m.cola.pedir({proyecto: m.proyecto, tarea: 'generar', plano: 1, prompt: 'x', segundos: 4, ...o});
const enIndice = (m, ...filas) => writeFileSync(join(m.proyecto, 'material', 'indice.md'), ['| archivo | tipo | toma o fondo | planos | nota |', '|---|---|---|---|---|', ...filas, ''].join('\n'));

test('a filmed take is never replaced, whatever name the clip asks for', async () => {
  const m = montar();
  enIndice(m, '| T04_a.mp4 | rodaje | T04 | 4 | — |');
  const original = readFileSync(join(m.proyecto, 'material', 'T04_a.mp4'));
  const indice = readFileSync(join(m.proyecto, 'material', 'indice.md'), 'utf8');
  for (const o of [{plano: 4, nombre: 'T04_a'}, {plano: 4, nombre: 't04_A'}, {tarea: 'retocar', plano: 4, video: 'material/T04_a.mp4', desde: 0, hasta: 4, nombre: 'T04_a'}]) assert.throws(() => pide(m, o), /T04_a\.mp4 ya existe.*original/);
  assert.equal(m.usadas.length, 0, 'nothing was spent');
  // The take arrives while the clip is being made: the clip takes another name.
  let soltar; const espera = new Promise((r) => { soltar = r; });
  const n = montar({flow: async (c, p, o) => { await espera; copyFileSync(muda, o.destino); return {creditos: 12}; }});
  const t = pide(n, {plano: 5, nombre: 'T05_b'});
  copyFileSync(clip, join(n.proyecto, 'material', 'T05_b.mp4'));
  enIndice(n, '| T05_b.mp4 | rodaje | T05 | 5 | — |');
  soltar();
  const r = await fin(n.cola, t);
  assert.equal(r.archivo, 'material/T05_b_omni.mp4', r.error);
  assert.deepEqual(readFileSync(join(n.proyecto, 'material', 'T05_b.mp4')), readFileSync(clip));
  assert.deepEqual(readFileSync(join(m.proyecto, 'material', 'T04_a.mp4')), original);
  assert.equal(readFileSync(join(m.proyecto, 'material', 'indice.md'), 'utf8'), indice);
});

test('a paid version is never overwritten, even when an older one was deleted', async () => {
  const m = montar();
  const guardados = join(m.proyecto, 'material', 'omni');
  mkdirSync(guardados);
  writeFileSync(join(guardados, 'G01_v2.mp4'), 'paid');
  copyFileSync(muda, join(m.proyecto, 'material', 'G01.mp4'));
  const t = await fin(m.cola, pide(m));
  assert.equal(t.estado, 'lista', t.error);
  assert.equal(readFileSync(join(guardados, 'G01_v2.mp4'), 'utf8'), 'paid');
  assert.ok(existsSync(join(guardados, 'G01_v3.mp4')));
});

test('a material folder that is a link to another place is refused before spending', () => {
  const m = montar();
  const ajena = mkdtempSync(join(raiz, 'ajena-'));
  rmSync(join(m.proyecto, 'material'), {recursive: true});
  symlinkSync(ajena, join(m.proyecto, 'material'), 'junction');
  assert.throws(() => pide(m), /enlace a otra carpeta/);
  assert.deepEqual(readdirSync(ajena), []);
});

test('the limit of the video also holds when a clip moves from Flow to the paid API', async () => {
  const m = montar({claves: 1, flow: () => { throw new ErrorOmni('saldo', 'Flow dice que no quedan créditos.'); }});
  m.cuentas.ajustar({topeUsdVideo: 0});
  const t = await fin(m.cola, pide(m));
  assert.equal(t.estado, 'error');
  assert.match(t.error, /tope por video es 0/);
  assert.deepEqual(m.usadas, ['c0@x.test'], 'the API was not asked');
  // And the other way: a source over its limit does not hide the one that fits.
  const n = montar({claves: 1});
  n.cuentas.ajustar({topeUsdVideo: 0, preferir: 'api'});
  assert.equal((await fin(n.cola, pide(n))).coste.creditos, 12);
});

test('two clips at once cannot spend more than what a key has left', async () => {
  const m = montar({cuentasFlow: 0, claves: 1, api: async (o) => { await new Promise((r) => setTimeout(r, 60)); copyFileSync(muda, o.destino); return {usd: 0.28}; }});
  m.cuentas.editar(m.ids[0], {presupuestoUsd: 0.3});
  const a = pide(m);
  assert.throws(() => pide(m, {plano: 2}), /sin presupuesto/);
  assert.equal((await fin(m.cola, a)).estado, 'lista');
  assert.equal(m.cuentas.gastadoEn(m.proyecto).usd, 0.28);
});

test('an account removed while its clip is made does not lose the clip, its cost or the queue', async () => {
  const quitar = (m) => m.cuentas.eliminar(m.ids[0]);
  const bien = montar({cuentasFlow: 0, claves: 1, api: async (o) => { quitar(bien); copyFileSync(muda, o.destino); return {usd: 0.28}; }});
  const t = await fin(bien.cola, pide(bien));
  assert.equal(t.estado, 'lista', t.error);
  assert.equal(bien.cuentas.gastadoEn(bien.proyecto).usd, 0.28, 'the money is written down');
  for (const motivo of ['saldo', 'sesion', 'limite']) {
    const mal = montar({cuentasFlow: 0, claves: 2, api: async (o) => { if (mal.usadas.length === 1) { quitar(mal); throw new ErrorOmni(motivo, 'no'); } copyFileSync(muda, o.destino); return {usd: 0.28}; }});
    const u = await fin(mal.cola, pide(mal));
    assert.equal(u.estado, 'lista', `${motivo}: ${u.error}`);
    assert.equal(mal.usadas.length, 2, 'the other key made it');
  }
});

test('after a restart, what was sent counts as spent once and what was still waiting costs nothing', async () => {
  const m = montar({flow: (c, p, o) => { o.alAvanzar('generando'); return new Promise(() => {}); }});
  const enviado = pide(m);
  const esperando = pide(m, {plano: 2});
  await new Promise((r) => setTimeout(r, 50));
  const abrir = () => new ColaOmni({cuentas: m.cuentas, carpeta: join(m.proyecto, '..', 'app'), flow: {}, api: async () => {}});
  const otra = abrir();
  assert.equal(otra.trabajo(enviado.id).motivo, 'incierto');
  assert.match(otra.trabajo(esperando.id).error, /No se gastó nada/);
  assert.equal(otra.trabajo(esperando.id).motivo, 'pedido');
  assert.equal(m.cuentas.gastadoEn(m.proyecto).creditos, 12);
  assert.equal(m.cuentas.resumen().total.creditos, 38);
  abrir();
  assert.equal(m.cuentas.gastadoEn(m.proyecto).creditos, 12, 'counted once');
});

test('the clip is made with the model asked, in the seconds that model has, and says when it had to be another', async () => {
  const vistos = [];
  const m = montar({modelo: 'auto', creditos: 200, flow: (c, p, o) => { vistos.push([p.modelo, p.segundos, p.topeCreditos]); copyFileSync(muda, o.destino); return {creditos: p.topeCreditos}; }});
  const a = await fin(m.cola, pide(m, {segundos: 5, modelo: 'veo'}));
  assert.equal(a.modelo, 'Veo 3.1 - Lite', a.error);
  assert.equal(a.coste.creditos, 10);
  assert.deepEqual(a.avisos, []);
  const b = await fin(m.cola, pide(m, {plano: 2, tarea: 'retocar', video: 'material/T04_a.mp4', desde: 0, hasta: 4, modelo: 'veo'}));
  assert.equal(b.modelo, 'Omni 1.2 Flash');
  assert.match(b.avisos.join(), /Veo 3\.1 - Lite.*Omni 1\.2 Flash/);
  m.cuentas.ajustar({modelo: 'Omni 1.2 Flash'});
  await fin(m.cola, pide(m, {plano: 3}));
  assert.deepEqual(vistos, [['Veo 3.1 - Lite', 8, 10], ['Omni 1.2 Flash', 4, 12], ['Omni 1.2 Flash', 4, 12]]);
  assert.throws(() => pide(m, {plano: 5, modelo: 'sora'}), /No hay ningún modelo «sora»/);
});

test('without FFmpeg the clip could not be saved, so it is refused before spending', () => {
  const m = montar();
  m.cola.herramientas = () => false;
  assert.throws(() => pide(m), /Falta FFmpeg.*No se gastó nada/);
  assert.deepEqual(m.usadas, []);
  assert.equal(m.cuentas.resumen().total.creditos, 50);
});
