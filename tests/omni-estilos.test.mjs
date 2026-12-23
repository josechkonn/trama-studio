import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import express from 'express';
import {registrarOmni} from '../resources/motor/omni/rutas.mjs';
import {crearManejadorOmni, mcpOmni} from '../resources/motor/omni/mcp.mjs';
import {bloqueOmni, estiloUsaOmni, libreUsaOmni} from '../resources/motor/omni/uso.mjs';
import {ErrorOmni} from '../resources/motor/omni/errores.mjs';
import {promptArquitectoEstilos} from '../resources/motor/laboratorio/taller-estilos.mjs';
import {ffmpegBin} from '../resources/motor/medicion.mjs';

let raiz, clip, servidor, url, omni, proyecto;
const pagina = {correo: 'uno@x.test', plan: 'pro', creditos: 50, abierta: [], lecturas: [], conectada: true};
const flow = {
  ocupado: false,
  asegurar: async (c, o) => { pagina.abierta.push([c.id, o]); return 1; },
  conSesion: async () => pagina.conectada,
  leerSaldo: async (c, o) => { pagina.lecturas.push(o.conModelos); return {creditos: pagina.creditos, renueva: Date.now() + 3600_000, correo: pagina.correo, plan: pagina.plan, ...(pagina.aviso ? {avisoModelos: pagina.aviso, proyecto: 'https://flow.google.com/project/p9'} : o.conModelos ? {proyecto: 'https://flow.google.com/project/p1', modelos: [{nombre: 'Omni 1.2 Flash', creditos: 24, segundos: 8}, {nombre: 'Veo 3.1 - Lite', creditos: 10, segundos: 8}]} : {})}; },
  generar: async (c, p, o) => { if (/RECHAZA/.test(p.prompt)) throw new ErrorOmni('rechazo', 'Flow no lo hizo'); copyFileSync(clip, o.destino); return {creditos: p.topeCreditos, saldo: null}; },
  olvidar: async (id) => pagina.abierta.push(['olvidada', id])
};
before(async () => {
  raiz = mkdtempSync(join(os.tmpdir(), 'omni-estilos-'));
  proyecto = join(raiz, 'proyecto'); mkdirSync(join(proyecto, 'material'), {recursive: true});
  clip = join(raiz, 'clip.mp4');
  await promisify(execFile)(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=90x160:d=4:r=25', '-pix_fmt', 'yuv420p', clip]);
  const app = express(); app.use(express.json());
  omni = registrarOmni(app, {appSupport: raiz, flow, probarClave: async (k) => (k.endsWith('mala') ? {ok: false, error: 'Google no aceptó la clave.'} : {ok: true})});
  servidor = app.listen(0, '127.0.0.1'); await new Promise((r) => servidor.once('listening', r));
  url = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => { servidor.close(); rmSync(raiz, {recursive: true, force: true}); });
const pedir = async (ruta, body, method = body ? 'POST' : 'GET') => (await fetch(url + ruta, {method, ...(body ? {headers: {'content-type': 'application/json'}, body: JSON.stringify(body)} : {})})).json();

test('a Google account is added, signed in by the user in its own window, and its balance shows up', async () => {
  const alta = await pedir('/api/omni/cuentas', {tipo: 'flow'});
  assert.equal(alta.success, true);
  const id = alta.cuentas[0].id;
  assert.equal(alta.cuentas[0].nombre, 'Cuenta nueva', 'nothing to type: Flow says whose it is');
  assert.equal((await pedir('/api/omni/cuentas', {tipo: 'flow'})).cuentas.length, 1, 'pressing again goes on with the one that is waiting');
  assert.deepEqual(pagina.abierta.at(-1), [id, {alFrente: true}]);
  pagina.conectada = false;
  assert.equal((await pedir(`/api/omni/cuentas/${id}/conexion`)).conexion, 'esperando');
  pagina.conectada = true;
  const lista = await pedir(`/api/omni/cuentas/${id}/conexion`);
  assert.equal(lista.conexion, 'lista');
  assert.equal(lista.total.creditos, 50);
  assert.deepEqual([lista.cuentas[0].nombre, lista.cuentas[0].correo, lista.cuentas[0].plan, lista.cuentas[0].planNombre], ['uno@x.test', 'uno@x.test', 'pro', 'AI Pro']);
  assert.deepEqual(lista.cuentas[0].modelos, ['Omni 1.2 Flash', 'Veo 3.1 - Lite'], 'what Flow offers to this account');
  await pedir(`/api/omni/cuentas/${id}/conexion`);
  assert.deepEqual(pagina.lecturas, [true, false], 'the models are read when it connects, not at every look');
  assert.equal((await pedir('/api/omni/ajustes', {modelo: 'Omni 1.2 Flash'})).ajustes.modelo, 'Omni 1.2 Flash');
  await pedir('/api/omni/ajustes', {modelo: 'auto'});
  // An account nobody could name never looks connected: it would show credits that cannot be used.
  const sinNombre = await pedir('/api/omni/cuentas', {tipo: 'flow'});
  pagina.correo = null;
  const muda = await pedir(`/api/omni/cuentas/${sinNombre.abierta}/conexion`);
  assert.equal(muda.success, false);
  assert.match(muda.error, /qué cuenta es/);
  assert.equal(muda.total.creditos, 50, 'its credits are not counted');
  pagina.correo = 'uno@x.test';
  await pedir(`/api/omni/cuentas/${sinNombre.abierta}`, null, 'DELETE');
  // While Flow works for another account its page is not touched.
  flow.ocupado = true;
  assert.equal((await pedir(`/api/omni/cuentas/${id}/conexion`)).conexion, 'esperando');
  assert.match((await pedir(`/api/omni/cuentas/${id}/saldo`, {})).error, /ocupado/);
  flow.ocupado = false;
  // The same Google account twice would count its credits twice: the second one is taken away.
  const repetida = await pedir('/api/omni/cuentas', {tipo: 'flow'});
  const idRepetida = repetida.abierta;
  const doble = await pedir(`/api/omni/cuentas/${idRepetida}/conexion`);
  assert.equal(doble.success, false);
  assert.match(doble.error, /uno@x\.test ya estaba/);
  assert.equal(doble.cuentas.length, 1);
  assert.deepEqual(pagina.abierta.at(-1), ['olvidada', idRepetida]);
  // Not being able to read the models is said, and the project already opened is not lost.
  pagina.aviso = 'No encontré la lista de modelos en Flow';
  const aMedias = await pedir(`/api/omni/cuentas/${id}/saldo`, {});
  assert.equal(aMedias.success, true);
  assert.match(aMedias.aviso, /lista de modelos/);
  assert.equal(omni.cuentas.cuenta(id).proyectoFlow, 'https://flow.google.com/project/p9');
  assert.deepEqual(aMedias.cuentas[0].modelos, ['Omni 1.2 Flash', 'Veo 3.1 - Lite'], 'the ones read before stay');
  pagina.aviso = null;
  const otra = await pedir('/api/omni/cuentas', {tipo: 'flow', correo: 'dos@x.test'});
  const id2 = otra.cuentas[1].id;
  const cruzada = await pedir(`/api/omni/cuentas/${id2}/conexion`);
  assert.equal(cruzada.success, false);
  assert.match(cruzada.error, /uno@x\.test/);
  assert.equal(cruzada.total.creditos, 50);
  await pedir(`/api/omni/cuentas/${id2}`, null, 'DELETE');
  assert.deepEqual(pagina.abierta.at(-1), ['olvidada', id2]);
});

test('an API key is checked before saving it, needs a budget and never comes back whole', async () => {
  assert.match((await pedir('/api/omni/cuentas', {tipo: 'api', clave: 'AIzaCLAVEDEPRUEBAmala', presupuestoUsd: 5})).error, /no aceptó/);
  assert.match((await pedir('/api/omni/cuentas', {tipo: 'api', clave: 'AIzaCLAVEDEPRUEBA0001'})).error, /cuánto/i);
  const r = await pedir('/api/omni/cuentas', {tipo: 'api', clave: 'AIzaCLAVEDEPRUEBA0001', presupuestoUsd: 5});
  assert.equal(r.total.usd, 5);
  assert.ok(!JSON.stringify(r).includes('CLAVEDEPRUEBA'));
  await pedir(`/api/omni/cuentas/${r.cuentas.at(-1).id}`, null, 'DELETE');
});

test('the AI sees the balance, makes a shot, looks at its frames and hears why one failed', async () => {
  const m = crearManejadorOmni({url, proyecto, formato: 'horizontal'});
  assert.deepEqual(m.tools.map((t) => t.name), ['saldo_omni', 'generar_escena_omni', 'retocar_toma_omni', 'estado_omni']);
  assert.match(await m.call('saldo_omni'), /50 créditos.*Veo 3\.1 - Lite: 10 créditos.*5 clips.*Omni 1\.2 Flash.*2 clips/s);
  const [texto, imagen] = await m.call('generar_escena_omni', {plano: 3, prompt: 'A whale over the city', segundos: 4});
  assert.match(texto.text, /material\/G03\.mp4/);
  assert.match(texto.text, /Veo 3\.1 - Lite, 10 créditos/, 'the one that spends less');
  const [conOmni] = await m.call('generar_escena_omni', {plano: 4, prompt: 'x', segundos: 4, modelo: 'Omni'});
  assert.match(conOmni.text, /Omni 1\.2 Flash, 12 créditos/);
  assert.equal(imagen.type, 'image');
  assert.equal(omni.cola.listar(proyecto).at(-1).proyecto, proyecto);
  const [suelto] = await m.call('generar_escena_omni', {nombre: 'olas', prompt: 'Waves', segundos: 3});
  assert.match(suelto.text, /recursos\/omni\/olas\.mp4/);
  assert.ok(existsSync(join(proyecto, 'recursos', 'omni', 'olas.mp4')));
  await assert.rejects(() => m.call('generar_escena_omni', {plano: 5, prompt: 'RECHAZA', segundos: 3}), /Flow no lo hizo/);
  await assert.rejects(() => m.call('generar_escena_omni', {plano: 6, prompt: 'x', segundos: 10}), /créditos/);
});

test('a style uses Omni when its toolbox has AI video, or when it edits material, unless the creator turned it off', () => {
  assert.equal(estiloUsaOmni({herramientas: {activas: ['ia-video']}}), true);
  assert.equal(estiloUsaOmni({herramientas: {activas: ['2d']}, capacidades: {paneles: {material: true}}}), false);
  assert.equal(estiloUsaOmni({capacidades: {paneles: {material: true}}}), true);
  assert.equal(estiloUsaOmni({capacidades: {}}), false);
  assert.equal(estiloUsaOmni({herramientas: {activas: ['ia-video']}}, {omni: 'no'}), false);
  assert.equal(estiloUsaOmni(null), false);
  const [d] = mcpOmni({proyecto: '/p', formato: 'horizontal', serverUrl: 'http://127.0.0.1:1'});
  assert.equal(d.name, 'omni');
  assert.equal(d.env.TRAMA_PROYECTO, '/p');
  assert.equal(d.env.TRAMA_FORMATO, 'horizontal');
  assert.ok(existsSync(d.args[0]));
});

test('the rules say when to generate, when to retouch, and to agree the cost first', () => {
  const texto = bloqueOmni();
  for (const regla of [/no puede grabar/i, /retocar_toma_omni/, /saldo_omni/, /antes de gastar/i, /personas reales/i, /Opciones → Google Flow/, /Veo.*clips de 8 s/, /«modelo»/]) assert.match(texto, regla);
  assert.match(bloqueOmni('imposibles'), /no retoques/i);
  const arquitecto = promptArquitectoEstilos({sesion: {borrador: {manifest: {motorBase: 'compositor'}}}, mensaje: 'un estilo'});
  assert.match(arquitecto, /GOOGLE FLOW: Veo, Omni/);
  assert.match(arquitecto, /ia-video/);
  const servidor = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  assert.match(servidor, /registrarOmni\(app/);
  // A style without selectors of its own can use Omni too: its line goes before the block of the style's own fields.
  const turno = servidor.slice(servidor.indexOf('async function ejecutarAcp'));
  assert.ok(turno.indexOf('estiloUsaOmni(est') > 0 && turno.indexOf('estiloUsaOmni(est') < turno.indexOf('if(camposPropios.length){'));
});

test('the creator\'s own answer in the Laboratorio wins over the toolbox and the engine', () => {
  assert.equal(estiloUsaOmni({manifest: {googleFlow: true}, herramientas: {activas: ['2d']}}), true);
  assert.equal(estiloUsaOmni({manifest: {googleFlow: false}, herramientas: {activas: ['ia-video']}}), false);
  assert.equal(estiloUsaOmni({manifest: {googleFlow: false}, capacidades: {paneles: {material: true}}}), false);
  assert.equal(estiloUsaOmni({manifest: {googleFlow: true}}, {omni: 'no'}), false);
});

test('a process that only imports the server leaves the clips and the spending of the running studio alone', () => {
  const carpeta = mkdtempSync(join(os.tmpdir(), 'omni-ajeno-'));
  try {
    const datos = join(carpeta, 'data', 'omni');
    mkdirSync(datos, {recursive: true});
    const enCurso = JSON.stringify([{id: 'a1', estado: 'generando', paso: 'generando', proyecto: '/p', cuentaId: 'flow-1', coste: {creditos: 10, usd: 0}}]);
    writeFileSync(join(datos, 'trabajos.json'), enCurso);
    const {cuentas} = registrarOmni(express(), {appSupport: carpeta, retomar: false});
    assert.equal(readFileSync(join(datos, 'trabajos.json'), 'utf8'), enCurso);
    assert.equal(cuentas.gastadoEn('/p').creditos, 0);
    registrarOmni(express(), {appSupport: carpeta});
    assert.equal(cuentas.gastadoEn('/p').creditos, 10, 'the studio itself still settles what it left half done');
  } finally { rmSync(carpeta, {recursive: true, force: true}); }
  assert.match(readFileSync(new URL('../server.mjs', import.meta.url), 'utf8'), /registrarOmni\(app, \{[^}]*retomar: process\.env\.TRAMA_NO_LISTEN !== '1'/);
});

test('Libre uses Flow only while its switch is on, and never in the small internal jobs', () => {
  assert.equal(libreUsaOmni({style: 'libre', googleFlow: true, projectId: 'proj_1'}), true);
  assert.equal(libreUsaOmni({style: 'libre', googleFlow: false, projectId: 'proj_1'}), false);
  assert.equal(libreUsaOmni({style: 'libre', projectId: 'proj_1'}), false);
  assert.equal(libreUsaOmni({style: 'motion-flujo', googleFlow: true, projectId: 'proj_1'}), false);
  assert.equal(libreUsaOmni({style: 'libre', estiloUsuarioId: 'mi-estilo', googleFlow: true, projectId: 'proj_1'}), false);
  assert.equal(libreUsaOmni({style: 'libre', googleFlow: true, projectId: 'edicion-proj_1'}), false);
  const texto = bloqueOmni('libre');
  assert.match(texto, /GENERAR \(generar_escena_omni\)/);
  assert.doesNotMatch(texto, /solo planos que el creador no puede grabar/);
  assert.match(texto, /aprobar el guion/i);
  assert.match(texto, /recursos\/omni\/<nombre>\.mp4/);
});
