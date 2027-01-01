import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {cuerpoInteraccion, errorDeApi, generarConApi, medianochePacifico, usdDeUso} from '../resources/motor/omni/api.mjs';
import {NavegadorFlow, URL_FLOW, generarEnPagina, leerModelosEnPagina, leerSaldoEnPagina, saldoDeTexto} from '../resources/motor/omni/flow.mjs';
import {candidatosNavegador} from '../resources/motor/plataforma.mjs';

let dir, png, mp4;
before(() => {
  dir = mkdtempSync(join(os.tmpdir(), 'omni-fuentes-'));
  png = join(dir, 'a.png'); mp4 = join(dir, 'toma.mp4');
  writeFileSync(png, 'PNG'); writeFileSync(mp4, 'VIDEO-ORIGINAL');
});
after(() => rmSync(dir, {recursive: true, force: true}));

const json = (status, cuerpo, headers = {}) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), {status, headers});
const ARCHIVO = 'https://generativelanguage.googleapis.com/v1beta/files/abc';

test('the request follows the documented shape of the Interactions API', () => {
  assert.deepEqual(cuerpoInteraccion({prompt: 'A storm', segundos: 5, resolucion: '1080p', formato: 'vertical'}), {
    model: 'gemini-omni-1.2-flash', input: 'A storm',
    response_format: {type: 'video', delivery: 'uri', aspect_ratio: '9:16', resolution: '1080p', duration: '5s'}
  });
  const cuadros = cuerpoInteraccion({prompt: 'x', segundos: 5, formato: 'horizontal', imagenes: [{data: 'AA', mime_type: 'image/png'}], modo: 'cuadros'});
  assert.equal(cuadros.input[0].type, 'image');
  assert.equal(cuadros.input.at(-1).text, 'x');
  assert.equal(cuadros.generation_config.video_config.task, 'image_to_video');
  const retoque = cuerpoInteraccion({prompt: 'Remove the cable', videoUri: ARCHIVO});
  assert.deepEqual(retoque.input[0], {type: 'video', uri: ARCHIVO});
  assert.deepEqual(retoque.response_format, {type: 'video', delivery: 'uri'}, 'an edit keeps the length and frame of the take');
  assert.equal(retoque.generation_config.video_config.task, 'edit');
});

test('a clip is asked, waited for and downloaded with the key only in the header', async () => {
  const pedidas = [];
  let mirado = 0;
  const fetchImpl = async (url, init = {}) => {
    pedidas.push({url, init});
    if (url.endsWith('/interactions')) return json(200, {id: 'v1_x', status: 'completed', usage: {total_input_tokens: 100, output_tokens_by_modality: [{modality: 'video', tokens: 28960}]}, steps: [{type: 'model_output', content: [{type: 'video', mime_type: 'video/mp4', uri: `${ARCHIVO}:download?alt=media`}]}]});
    if (url === ARCHIVO) return json(200, {state: mirado++ ? 'ACTIVE' : 'PROCESSING'});
    return new Response('MP4');
  };
  const destino = join(dir, 'salida.mp4');
  const r = await generarConApi({clave: 'CLAVE', pedido: {prompt: 'x', segundos: 5, resolucion: '720p', formato: 'vertical'}, destino, fetchImpl, pausa: async () => {}});
  assert.equal(readFileSync(destino, 'utf8'), 'MP4');
  assert.ok(Math.abs(r.usd - 0.348) < 0.001, `real cost from the tokens: ${r.usd}`);
  assert.ok(pedidas.every((p) => !p.url.includes('CLAVE')));
  assert.ok(pedidas.every((p) => new Headers(p.init.headers).get('x-goog-api-key') === 'CLAVE'));
  assert.equal(usdDeUso(undefined), null);
});

test('a retouch uploads the take first and the key is never sent to another host', async () => {
  const urls = [];
  const fetchImpl = async (url, init = {}) => {
    urls.push(url);
    if (url.endsWith('/upload/v1beta/files')) return json(200, {}, {'x-goog-upload-url': 'https://generativelanguage.googleapis.com/upload/sesion'});
    if (url.endsWith('/upload/sesion')) { assert.equal(String(init.body), 'VIDEO-ORIGINAL'); return json(200, {file: {name: 'files/abc', uri: ARCHIVO, state: 'PROCESSING'}}); }
    if (url === ARCHIVO) return json(200, {state: 'ACTIVE'});
    if (url.endsWith('/interactions')) { assert.equal(JSON.parse(init.body).input[0].uri, ARCHIVO); return json(200, {status: 'completed', steps: [{type: 'model_output', content: [{type: 'video', data: Buffer.from('NUEVO').toString('base64')}]}]}); }
    throw new Error(`inesperada ${url}`);
  };
  const destino = join(dir, 'retocada.mp4');
  await generarConApi({clave: 'K', pedido: {prompt: 'x', video: mp4}, destino, fetchImpl, pausa: async () => {}});
  assert.equal(readFileSync(destino, 'utf8'), 'NUEVO');
  const ajena = async (url) => (url.endsWith('/interactions') ? json(200, {status: 'completed', steps: [{type: 'model_output', content: [{type: 'video', uri: 'https://otro.example/x'}]}]}) : assert.fail('se envió la clave fuera'));
  await assert.rejects(generarConApi({clave: 'K', pedido: {prompt: 'x', segundos: 3}, destino, fetchImpl: ajena, pausa: async () => {}}), /dirección/);
});

test('a retouch can carry images of the look: the take goes first, then the images, then the text', async () => {
  const edicion = cuerpoInteraccion({prompt: 'Follow the guide', videoUri: ARCHIVO, imagenes: [{data: 'QQ==', mime_type: 'image/png'}]});
  assert.deepEqual(edicion.input.map((x) => x.type), ['video', 'image', 'text']);
  assert.equal(edicion.generation_config.video_config.task, 'edit');
  assert.deepEqual(cuerpoInteraccion({prompt: 'x', videoUri: ARCHIVO}).input.map((x) => x.type), ['video', 'text']);
  let enviado;
  const fetchImpl = async (url, init = {}) => {
    if (url.endsWith('/upload/v1beta/files')) return json(200, {}, {'x-goog-upload-url': 'https://generativelanguage.googleapis.com/upload/sesion'});
    if (url.endsWith('/upload/sesion')) return json(200, {file: {name: 'files/abc', uri: ARCHIVO, state: 'ACTIVE'}});
    enviado = JSON.parse(init.body);
    return json(200, {status: 'completed', steps: [{type: 'model_output', content: [{type: 'video', data: Buffer.from('N').toString('base64')}]}]});
  };
  await generarConApi({clave: 'K', pedido: {prompt: 'x', video: mp4, referencias: [png]}, destino: join(dir, 'guiada.mp4'), fetchImpl, pausa: async () => {}});
  assert.deepEqual(enviado.input.map((x) => x.type), ['video', 'image', 'text']);
  assert.equal(enviado.input[1].mime_type, 'image/png');
});

test('each API error says whether to change account, wait or stop', async () => {
  const t = Date.UTC(2026, 11, 21, 12);
  assert.equal(errorDeApi(402, {error: {code: 'payment_required', message: 'Your Prepay credit balance is depleted.'}}, t).motivo, 'saldo');
  assert.equal(errorDeApi(401, {error: {message: 'bad key'}}, t).motivo, 'sesion');
  const dia = errorDeApi(429, {error: {code: 'quota_exceeded', message: 'You have exceeded your daily quota.'}}, t);
  assert.equal(dia.motivo, 'limite');
  assert.equal(dia.hasta, Date.UTC(2026, 11, 22, 8), 'daily limits come back at midnight Pacific');
  assert.equal(medianochePacifico(t), Date.UTC(2026, 11, 22, 8));
  assert.ok(errorDeApi(429, {error: {code: 'rate_limit_exceeded'}}, t).hasta - t <= 60_000);
  assert.equal(errorDeApi(400, {error: {message: 'Invalid duration'}}, t).motivo, 'pedido');
  assert.equal(errorDeApi(503, {}, t).motivo, 'red');
  const bloqueada = async () => json(200, {status: 'failed', errors: [{code: 'safety', message: 'blocked'}]});
  await assert.rejects(generarConApi({clave: 'K', pedido: {prompt: 'x', segundos: 3}, destino: join(dir, 'n.mp4'), fetchImpl: bloqueada, pausa: async () => {}}), (e) => e.motivo === 'rechazo');
  const cortada = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(generarConApi({clave: 'K', pedido: {prompt: 'x', segundos: 3}, destino: join(dir, 'n.mp4'), fetchImpl: cortada, pausa: async () => {}}), (e) => e.motivo === 'incierto');
});

test('the balance is read from the text of the Flow menu, in Spanish and English', () => {
  const t = new Date(2026, 11, 21, 10, 0).getTime();
  assert.deepEqual(saldoDeTexto('Google AI Pro\n1,050 credits\nDaily credits refresh at 3:30 PM', t), {creditos: 1050, renueva: new Date(2026, 11, 21, 15, 30).getTime()});
  assert.deepEqual(saldoDeTexto('26 créditos\nLos créditos diarios se renuevan a las 09:15', t), {creditos: 26, renueva: new Date(2026, 11, 22, 9, 15).getTime()});
  assert.deepEqual(saldoDeTexto('970 créditos de Google Flow\nSe restablece el 19 ene a la(s) 12:39 p.m.', t), {creditos: 970, renueva: new Date(2027, 0, 19, 12, 39).getTime()});
  assert.deepEqual(saldoDeTexto('movie_filter_auto\n1,050 Google Flow credits\nResets Jan 15 at 9:56 PM\nUpgrade', t), {creditos: 1050, renueva: new Date(2027, 0, 15, 21, 56).getTime()}, 'Flow in English puts its name before «credits»');
  assert.deepEqual(saldoDeTexto('970 credits\nResets on Dec 28 at 9:05 AM', t), {creditos: 970, renueva: new Date(2026, 11, 28, 9, 5).getTime()});
  assert.deepEqual(saldoDeTexto('0 créditos', t), {creditos: 0, renueva: null});
  const fin = new Date(2026, 11, 31, 10, 0).getTime();
  assert.equal(saldoDeTexto('970 créditos\nSe restablece el 31 dic a la(s) 9:59 a.m.', fin).renueva, null, 'a moment ago is not next year');
  assert.equal(saldoDeTexto('970 credits\nResets on Jan 2 at 9:05 AM', fin).renueva, new Date(2027, 0, 2, 9, 5).getTime());
  assert.equal(saldoDeTexto('Configuración', t), null);
});

// A stand-in for the Flow page with the controls the driver uses, as they were in a real account on 2026-12-21: projects in
// their own tab, an account panel that Escape does not close, two results per request, and a length bar that counts from 0.
const CHIP = '<button class=chip-container onclick=this.remove()><img><mat-icon>cancel</mat-icon></button>';
// A finished clip as Flow draws it: its icon, its picture, and a title and a download button that only show with the mouse over it.
const LISTA = '<flow-video-tile><img class=thumbnail width=90 height=160 src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"><mat-icon>play_circle</mat-icon><button class=download-button style="visibility:hidden"><mat-icon>download</mat-icon></button><span style="visibility:hidden">Waves</span></flow-video-tile>';
const PAGINA = (extra = '') => `<!doctype html><meta charset=utf-8><style>mat-icon{display:inline-block}</style>
<button class="header-user-button" aria-label="Cuenta de Google: Ana (ana@x.test)" onclick="menu.hidden=!menu.hidden">A</button>
<div id=menu hidden role=dialog style="position:fixed;inset:0;z-index:9;background:#fff"><button onclick="menu.hidden=true"><mat-icon>close</mat-icon></button><span>Ana</span><span>ana@x.test</span><span>PRO</span>
<div><mat-icon>movie_filter_auto</mat-icon><div>970 créditos de Google Flow</div><div>Se restablece el 19 ene a la(s) 12:39 p.m.</div></div></div>
<div id=portada><button><mat-icon>add</mat-icon></button><button role=tab><mat-icon>spark</mat-icon>Flujos rápidos</button><button role=tab onclick="proyectos.hidden=false"><mat-icon>grid_view</mat-icon>Proyectos</button>
<div id=proyectos hidden><button class="projects-grid-new-project-button" onclick="location.href='${URL_FLOW}project/p1'"><mat-icon>add</mat-icon>Proyecto nuevo</button></div></div>
<div id=avisos role=status></div><div id=rejilla></div>
<div class="base-prompt-box"><div class="prompt-top-row" id=fila></div><button id=mas onclick="subir.hidden=false"><mat-icon>add</mat-icon></button>
<div role=textbox contenteditable id=caja></div><button id=ajustes onclick="panel.hidden=!panel.hidden"><mat-icon>crop_9_16</mat-icon></button><button id=enviar><mat-icon>arrow_forward</mat-icon></button></div>
<div id=panel hidden><button role=radio data-v><mat-icon>videocam</mat-icon></button><button role=radio><mat-icon>chrome_extension</mat-icon></button><button role=radio><mat-icon>crop_free</mat-icon></button>
<button role=radio onclick="f='9:16'"><mat-icon>crop_9_16</mat-icon></button><button role=radio onclick="f='16:9'"><mat-icon>crop_16_9</mat-icon></button><button role=radio onclick="n=1;pon()">x1</button><button role=radio aria-checked=true onclick="n=2;pon()">x2</button>
<button onclick="modelos.hidden=false"><mat-icon>arrow_drop_down</mat-icon></button><div id=modelos hidden><button role=menuitem onclick="usa('omni')"><mat-icon>volume_up</mat-icon><span>Omni 1.2 Flash</span></button><button role=menuitem onclick="usa('espera')"><mat-icon>volume_up</mat-icon><span>Veo 3.1 - Lite [Lower Priority]</span></button><button role=menuitem onclick="usa('veo')"><mat-icon>volume_up</mat-icon><span>Veo 3.1 - Lite</span><small>New</small></button></div>
<div id=deOmni><button role=radio onclick="r=1;pon()">360p <mat-icon>info</mat-icon></button><button role=radio onclick="r=3;pon()">720p</button>
<div id=largo><span id=dice>8 s</span><input id=barra type=range min=0 max=12 value=5 oninput="s=+this.value+3;pon()"></div></div>
<div id=conLargos hidden><button role=radio onclick="s=4;pon()">4s</button><button role=radio onclick="s=6;pon()">6s</button><button role=radio aria-checked=true onclick="s=8;pon()">8s</button></div><p id=coste>48 créditos</p></div>
<div id=subir hidden class="cdk-overlay-pane"><button role=option onclick="window.vieja=1;pone();subir.hidden=true">${png.split(/[\\/]/).pop()} ${mp4.split(/[\\/]/).pop()}</button><button onclick="entrada.click()"><mat-icon>upload</mat-icon></button><input type=file id=entrada style="display:none" onchange="const b=document.createElement('button');b.setAttribute('role','option');const v=/mp4$/.test(this.files[0].name);b.textContent=this.files[0].name.replace(/[.]mp4$/,'');let sube=true;setTimeout(()=>sube=false,400);b.onclick=()=>{if(sube)return;pone();subir.hidden=true;if(v){s=4;pon()}};subir.append(b)"></div>
<div id=ctx hidden><button role=menuitem><mat-icon>play_movies</mat-icon>Agregar a escena</button><button role=menuitem aria-haspopup=menu onclick="sub.hidden=false"><mat-icon>download</mat-icon>Descargar</button></div>
<div id=sub hidden><button role=menuitem onclick="baja('GIF')">270p<span>GIF animado</span></button><button role=menuitem onclick="baja()">720p<span>Tamaño original</span></button><button role=menuitem onclick="baja('BIG')">1080p<span>Reescalado</span></button></div>
<script>const baja=(x)=>{const a=document.createElement('a');a.download='x.mp4';a.href=window.URL.createObjectURL(new Blob([cual.dataset.vieja?'OLD':x||'CLIP '+caja.innerText+' '+f+' '+s+' '+fila.children.length+(m==='omni'?'':' '+m)]));a.click()};
const LISTA='${LISTA}',nueva=(html='')=>{const x=document.createElement('flow-tile-container');x.innerHTML=html;rejilla.prepend(x);return x};let tarjeta,cual;
const pone=()=>fila.insertAdjacentHTML('beforeend','${CHIP}');let r=3,s=8,f='',m='omni',n=2;if(location.pathname.includes('/project/'))portada.remove();function pon(){dice.textContent=s+' s';barra.value=s-3;coste.textContent=(m==='omni'?s*r:m==='veo'?10:0)*n+' créditos'}
function usa(x){m=x;s=8;modelos.hidden=true;deOmni.hidden=x!=='omni';conLargos.hidden=x!=='espera';pon()}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){panel.hidden=true}});
rejilla.addEventListener('contextmenu',e=>{e.preventDefault();cual=e.target.closest('flow-tile-container');ctx.hidden=false});
enviar.onclick=()=>{window.enviados=(window.enviados||0)+1;tarjeta=nueva();${extra || "tarjeta.textContent='12%';setTimeout(()=>tarjeta.innerHTML=LISTA,300)"}};</script>`;

const exe = candidatosNavegador().find((p) => existsSync(p));
async function conPagina(html, fn) {
  const {chromium} = await import('playwright-core');
  const browser = await chromium.launch({executablePath: exe, headless: true});
  try {
    const page = await browser.newPage();
    await page.route('**/*', (r) => r.fulfill({contentType: 'text/html', body: html}));
    return await fn(page);
  } finally { await browser.close(); }
}
// The browser of an account whose window is already open on this page: no real one is launched.
const enPagina = (page) => Object.assign(new NavegadorFlow(dir, {responde: async () => true}), {
  asegurar: async () => 1, conectar: async () => ({contexts: () => [{pages: () => [page]}], close: async () => {}})
});
const rapido = {asienta: 60, aparece: 1500, sinAvance: 1500, descarga: 5000, control: 2000, firme: 500, permiso: 300};

test('Flow is driven end to end: format, seconds, reference, cost before sending, and download', {skip: !exe, timeout: 180_000}, async () => {
  await conPagina(PAGINA(), async (page) => {
    const s = await leerSaldoEnPagina(page);
    assert.equal(s.creditos, 970);
    assert.equal(s.correo, 'ana@x.test');
    assert.equal(s.plan, 'pro', 'the plan is read too: nobody has to type it');
    assert.equal(new Date(s.renueva).getDate(), 19);
    assert.equal(await page.locator('#menu').isVisible(), false, 'the panel is closed: it covers the whole page');
    const destino = join(dir, 'flow.mp4');
    const pasos = [];
    const r = await generarEnPagina(page, {prompt: 'A storm over\nthe sea', formato: 'horizontal', segundos: 5, resolucion: '720p', modelo: 'Omni 1.2 Flash', referencias: [png], topeCreditos: 15}, {destino, alAvanzar: (p) => pasos.push(p), tiempos: rapido});
    assert.equal(readFileSync(destino, 'utf8').trim(), 'CLIP A storm over the sea 16:9 5 1');
    assert.equal(r.creditos, 15);
    assert.equal(await page.evaluate(() => window.vieja), undefined, 'the file of today is used, not an older one with the same name');
    assert.deepEqual(pasos, ['preparando', 'generando', 'descargando']);
  });
});

test('a clip menu that does not open the first time is asked again: the clip is paid and the download is free', {skip: !exe, timeout: 180_000}, async () => {
  const html = PAGINA().replace("cual=e.target.closest('flow-tile-container');", "if(!window.falló){window.falló=1;return}cual=e.target.closest('flow-tile-container');");
  await conPagina(html, async (page) => {
    const destino = join(dir, 'segundo-intento.mp4');
    await generarEnPagina(page, {prompt: 'again', formato: 'horizontal', segundos: 5, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 15}, {destino, tiempos: rapido});
    assert.match(readFileSync(destino, 'utf8'), /^CLIP again/);
    assert.equal(await page.evaluate(() => window.enviados), 1, 'the clip is not made twice');
  });
});

test('a project that opens with the agent on is put back on the box with the video settings', {skip: !exe, timeout: 180_000}, async () => {
  // A new account on 2026-12-31: the agent has a side panel and, once closed, a switch that hides the video settings.
  const agente = '<flow-agent-panel><button onclick="this.parentElement.remove();normal.hidden=false"><mat-icon>right_panel_close</mat-icon></button><div class=base-prompt-box><div role=textbox contenteditable>&nbsp;</div><button><mat-icon>arrow_forward</mat-icon></button></div></flow-agent-panel>';
  const html = PAGINA().replace('<div class="base-prompt-box"><div class="prompt-top-row"', `${agente}<div id=normal hidden><div class="base-prompt-box"><div class="prompt-top-row"`).replace('<div id=panel hidden>', '</div><div id=panel hidden>')
    .replace('<button id=ajustes ', '<flow-agent-mode-switch><button aria-pressed=true onclick="const v=this.getAttribute(\'aria-pressed\')===\'true\';this.setAttribute(\'aria-pressed\',!v);ajustes.hidden=!v"><mat-icon>spark</mat-icon></button></flow-agent-mode-switch><button hidden id=ajustes ');
  await conPagina(html, async (page) => {
    const {modelos} = await leerModelosEnPagina(page, {tiempos: rapido});
    assert.ok(modelos.some((m) => m.nombre === 'Omni 1.2 Flash'));
    await leerModelosEnPagina(page, {proyecto: `${URL_FLOW}project/p1`, tiempos: rapido}); // the agent is on again in a page just loaded
    assert.equal(await page.evaluate(() => window.enviados || 0), 0);
  });
});

test('Flow never sends a clip that costs more than what was accepted', {skip: !exe, timeout: 180_000}, async () => {
  await conPagina(PAGINA(), async (page) => {
    await assert.rejects(generarEnPagina(page, {prompt: 'x', formato: 'vertical', segundos: 8, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 10}, {destino: join(dir, 'no.mp4'), tiempos: rapido}), (e) => e.motivo === 'pedido' && /24/.test(e.message));
    assert.equal(await page.evaluate(() => window.enviados || 0), 0);
  });
});

test('an unusual activity notice, a spent balance and a changed page are told apart', {skip: !exe, timeout: 180_000}, async () => {
  const pedido = {prompt: 'x', formato: 'vertical', segundos: 8, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 24};
  const correr = (html) => conPagina(html, (page) => generarEnPagina(page, pedido, {destino: join(dir, 'no.mp4'), tiempos: rapido}).then(() => null, (e) => e));
  assert.equal((await correr(PAGINA("avisos.textContent='We noticed some unusual activity'"))).motivo, 'inusual');
  assert.equal((await correr(PAGINA("avisos.textContent='No tienes suficientes créditos'"))).motivo, 'saldo');
  assert.equal((await correr(PAGINA("tarjeta.textContent='This prompt might violate our policies'"))).motivo, 'rechazo');
  const otra = await correr(PAGINA().replace('crop_9_16</mat-icon></button><button id=enviar', 'tune</mat-icon></button><button id=enviar'));
  assert.equal(otra.motivo, 'interfaz');
  assert.match(otra.message, /No se gastó nada/);
});

test('the browser is opened visible, with its own profile and without hiding what it is', async () => {
  const lanzados = [];
  const nav = new NavegadorFlow(dir, {ejecutable: () => '/Apps/Google Chrome.app/Contents/MacOS/Google Chrome', lanzar: (cmd, args) => lanzados.push([cmd, ...args].join(' ')), responde: async () => lanzados.length > 0, puertoLibre: async () => 5555, plataforma: 'darwin'});
  await nav.asegurar({id: 'flow-1'}, {alFrente: true});
  assert.match(lanzados[0], /user-data-dir=.*perfiles.flow-1/);
  assert.match(lanzados[0], /flow\.google\.com/);
  assert.doesNotMatch(lanzados[0], /headless|AutomationControlled|user-agent/i);
  assert.throws(() => nav.perfil('../fuera'), /cuenta/);
});

test('a page that is still loading or signed out does not count as signed in, and a frozen window does not block the queue', async () => {
  const {createServer} = await import('node:http');
  let paginas = [];
  const srv = createServer((q, r) => r.end(q.url === '/json/list' ? JSON.stringify(paginas) : '{}')).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const raiz = mkdtempSync(join(os.tmpdir(), 'omni-sesion-'));
  try {
    const nav = new NavegadorFlow(raiz, {responde: async () => true});
    const cuenta = {id: 'flow-aaaa'};
    mkdirSync(nav.perfil(cuenta.id), {recursive: true});
    writeFileSync(join(nav.perfil(cuenta.id), 'puerto-trama'), String(srv.address().port));
    const con = async (url, title) => { paginas = [{type: 'page', url, title}]; return nav.conSesion(cuenta); };
    assert.equal(await con(URL_FLOW, ''), false);
    assert.equal(await con(URL_FLOW, 'flow.google.com'), false);
    assert.equal(await con(`${URL_FLOW}about`, 'Google Flow - AI Creative Studio'), false);
    assert.equal(await con('https://accounts.google.com/v3/signin', 'Sign in'), false);
    assert.equal(await con(URL_FLOW, 'Google Flow'), true);
    nav.conectar = async () => { throw new Error('Timeout 20000ms exceeded'); };
    await assert.rejects(() => nav.leerSaldo(cuenta), (e) => e.motivo === 'interfaz' && /no responde/.test(e.message));
    assert.equal(nav.ocupado, false);
  } finally { srv.close(); rmSync(raiz, {recursive: true, force: true}); }
});

test('an answer that arrives cut may have been charged; a redirect is followed without the key', async () => {
  const pedido = {prompt: 'x', segundos: 3};
  let veces = 0;
  const cortada = async () => { veces++; return new Response('{"status":"comp', {status: 200}); };
  await assert.rejects(generarConApi({clave: 'K', pedido, destino: join(dir, 'n.mp4'), fetchImpl: cortada, pausa: async () => {}}), (e) => e.motivo === 'incierto');
  assert.equal(veces, 1, 'not asked again');
  // Google does not bill 5xx answers: 500 and 503 are asked again, and a 504 would only run out of time once more.
  for (const [status, total] of [[503, 3], [504, 1]]) {
    let n = 0;
    await assert.rejects(generarConApi({clave: 'K', pedido, destino: join(dir, 'n.mp4'), fetchImpl: async () => { n++; return json(status, {}); }, pausa: async () => {}}), (e) => e.motivo === 'red');
    assert.equal(n, total);
  }
  const pedidas = [];
  const conSalto = async (url, init = {}) => {
    pedidas.push({url, init});
    if (url.endsWith('/interactions')) return json(200, {status: 'completed', steps: [{content: [{type: 'video', uri: `${ARCHIVO}:download?alt=media`}]}]});
    if (url === ARCHIVO) return json(200, {state: 'ACTIVE'});
    if (url.startsWith('https://otro.example/')) return new Response('MP4');
    return new Response(null, {status: 302, headers: {location: 'https://otro.example/v.mp4'}});
  };
  const destino = join(dir, 'salto.mp4');
  await generarConApi({clave: 'K', pedido, destino, fetchImpl: conSalto, pausa: async () => {}});
  assert.equal(readFileSync(destino, 'utf8'), 'MP4');
  assert.ok(pedidas.every((p) => p.init.redirect === 'manual'));
  assert.equal(new Headers(pedidas.at(-1).init.headers).get('x-goog-api-key'), null);
});

test('a retouch is priced with the take already in place, and accepting the rights over a video is left to the user', {skip: !exe, timeout: 180_000}, async () => {
  const pedido = {prompt: 'Remove the cable', formato: 'vertical', segundos: 4, resolucion: '720p', modelo: 'Omni 1.2 Flash', tarea: 'retocar', video: mp4, topeCreditos: 12};
  const destino = join(dir, 'retoque.mp4');
  await conPagina(PAGINA(), async (page) => {
    assert.equal((await generarEnPagina(page, pedido, {destino, tiempos: rapido})).creditos, 12, 'before the take is there, Flow shows the price of 8 s');
    assert.equal(readFileSync(destino, 'utf8').trim(), 'CLIP Remove the cable 9:16 4 1');
    await generarEnPagina(page, {...pedido, referencias: [png, png]}, {destino, tiempos: rapido});
    assert.equal(readFileSync(destino, 'utf8').trim(), 'CLIP Remove the cable 9:16 4 3', 'the take and the two images of the look go together');
    await assert.rejects(generarEnPagina(page, {...pedido, topeCreditos: 11}, {destino, tiempos: rapido}), (e) => e.motivo === 'pedido' && /12/.test(e.message));
  });
  const aviso = (alAceptar = '') => `document.body.insertAdjacentHTML('beforeend','<mat-dialog-container onclick=this.remove() style=position:fixed;inset:0;z-index:20>Derechos para usar este video</mat-dialog-container>')${alAceptar}`;
  const conAviso = PAGINA().replace('onchange="', `onchange="setTimeout(()=>{${aviso()}},700);return;`);
  await conPagina(conAviso, async (page) => {
    await assert.rejects(generarEnPagina(page, pedido, {destino, tiempos: rapido}), (e) => e.motivo === 'pedido' && e.dejarAbierta && /Derechos/.test(e.message) && /respóndelo tú/.test(e.message));
    assert.equal(await page.evaluate(() => window.enviados || 0), 0);
    // The next clip of the queue does not wipe the notice the user was asked to answer.
    let vistas = 0;
    const nav = Object.assign(enPagina(page), {mostrar: async () => { vistas++; }});
    const cuenta = {id: 'cuenta-1', proyectoFlow: `${URL_FLOW}project/p1`, saldo: {creditos: 900, leido: Date.now()}};
    await assert.rejects(nav.generar(cuenta, pedido, {destino, tiempos: rapido}), (e) => e.dejarAbierta);
    assert.equal(vistas, 1, 'the window comes forward for the notice');
    const suelto = {prompt: 'x', formato: 'vertical', segundos: 5, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 15};
    await assert.rejects(nav.generar(cuenta, suelto, {destino, tiempos: rapido}), (e) => e.motivo === 'pedido' && /aviso/.test(e.message), 'and it does not go to the paid API because of that');
    assert.equal(await page.locator('mat-dialog-container').count(), 1);
    await page.locator('mat-dialog-container').click();
    assert.equal((await nav.generar(cuenta, suelto, {destino, tiempos: rapido})).creditos, 15);
  });
  // Saying no to the notice is a no: the take is not offered to another source.
  await conPagina(PAGINA().replace('onchange="', `onchange="${aviso()};return;`), async (page) => {
    const alAvanzar = (p) => { if (p === 'permiso') setTimeout(() => page.locator('mat-dialog-container').click(), 200); };
    await assert.rejects(generarEnPagina(page, pedido, {destino, alAvanzar, tiempos: {...rapido, permiso: 5000, subida: 900}}), (e) => e.motivo === 'pedido' && /No se gastó nada/.test(e.message));
    assert.equal(await page.evaluate(() => window.enviados || 0), 0);
  });
  // Answered in time, the same clip goes on by itself.
  await conPagina(PAGINA().replace('onchange="', `onchange="${aviso()};`), async (page) => {
    const pasos = [];
    const alAvanzar = (p) => { pasos.push(p); if (p === 'permiso') setTimeout(() => page.locator('mat-dialog-container').click(), 300); };
    await generarEnPagina(page, pedido, {destino, alAvanzar, tiempos: {...rapido, permiso: 5000}});
    assert.deepEqual(pasos, ['preparando', 'permiso', 'preparando', 'generando', 'descargando']);
  });
});

test('nothing goes out with an old price, leftovers of another request or a length that was not set', {skip: !exe, timeout: 180_000, concurrency: 3}, async (t) => {
  const pedido = {prompt: 'New', formato: 'vertical', segundos: 5, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 15};
  const retoque = {...pedido, segundos: 8, tarea: 'retocar', video: mp4, topeCreditos: 24};
  let n = 0;
  const sale = (nombre, html, extra, clip) => t.test(nombre, () => conPagina(html, async (page) => {
    const destino = join(dir, `limpio-${n++}.mp4`);
    await generarEnPagina(page, {...pedido, ...extra}, {destino, tiempos: rapido});
    assert.equal(readFileSync(destino, 'utf8').trim(), clip);
  }));
  const noSale = (nombre, html, extra, motivo, dice) => t.test(nombre, () => conPagina(html, async (page) => {
    await assert.rejects(generarEnPagina(page, {...pedido, ...extra}, {destino: join(dir, 'no.mp4'), tiempos: rapido}), (e) => e.motivo === motivo && dice.test(e.message));
    assert.equal(await page.evaluate(() => window.enviados || 0), 0);
  }));
  const tarde = (ms) => PAGINA().replace("deOmni.hidden=x!=='omni'", `deOmni.hidden=x!=='omni';largo.hidden=true;if(${ms})setTimeout(()=>largo.hidden=false,${ms})`);
  await Promise.all([
    noSale('Flow measures the take after showing it, and the price goes up a moment later', PAGINA().replace('if(v){s=4;pon()}', 'if(v)setTimeout(()=>{s=12;pon()},350)'), retoque, 'pedido', /36/),
    // It never repeats a value: alternating two could be read as the same one every time on a loaded computer.
    noSale('a price that does not stop changing is no price', PAGINA().replace('if(v){s=4;pon()}', 'if(v)setInterval(()=>{s++;pon()},40)'), retoque, 'interfaz', /cuesta/),
    sale('a file and a text left by an earlier request are not part of this one', PAGINA().replace('function pon()', "if(location.pathname.includes('/project/')){pone();caja.textContent='Old draft'}function pon()"), {}, 'CLIP New 9:16 5 0'),
    sale('a chip may hold a video and its picture: two references are two files', PAGINA().replaceAll('<img><mat-icon>cancel', '<video></video><img><mat-icon>cancel'), {referencias: [png, png]}, 'CLIP New 9:16 5 2'),
    sale('the length control can be drawn late', tarde(700), {}, 'CLIP New 9:16 5 0'),
    noSale('without the length control the clip would last whatever Flow remembers', tarde(0), {}, 'interfaz', /duración/)
  ]);
});

test('an old balance is read again before sending, and without credits nothing is sent', {skip: !exe, timeout: 180_000}, async () => {
  await conPagina(PAGINA().replace('970 créditos', '2 créditos'), async (page) => {
    await page.goto(URL_FLOW);
    const nav = enPagina(page);
    const pedido = {prompt: 'x', formato: 'vertical', segundos: 5, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 15};
    await assert.rejects(nav.generar({id: 'cuenta-1', saldo: {creditos: 0, leido: Date.now() - 25 * 3600_000}}, pedido, {destino: join(dir, 'no.mp4'), tiempos: rapido}), (e) => e.motivo === 'saldo' && /2 créditos/.test(e.message));
    assert.equal(await page.evaluate(() => window.enviados || 0), 0);
  });
});

test('the clip that comes out is the one just asked for, and nothing half known is called a refusal', {skip: !exe, timeout: 180_000}, async (t) => {
  const pedido = {prompt: 'New', formato: 'vertical', segundos: 8, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 24};
  const conViejo = (extra) => PAGINA(extra).replace('</script>', "if(!location.pathname.endsWith('/'))nueva(LISTA).dataset.vieja=1</script>");
  const caso = (nombre, html, espera) => t.test(nombre, () => conPagina(html, async (page) => {
    const destino = join(dir, `sale-${nombre.length}.mp4`);
    const r = await generarEnPagina(page, pedido, {destino, tiempos: rapido}).then(() => readFileSync(destino, 'utf8').trim(), (e) => `${e.motivo}: ${e.message}`);
    assert.match(r, espera);
  }));
  await Promise.all([
    caso('an earlier clip of the project is not taken for the new one', conViejo("tarjeta.remove();setTimeout(()=>{tarjeta=nueva('12%');setTimeout(()=>tarjeta.innerHTML=LISTA,300)},700);rejilla.querySelector('span').style.visibility='visible'"), /^CLIP New/),
    caso('if the new clip never shows, the earlier one is not delivered', conViejo('tarjeta.remove()'), /^incierto: .*no mostró/),
    caso('a clip without its picture yet is not finished', PAGINA("tarjeta.innerHTML='<mat-icon>play_circle</mat-icon>';setTimeout(()=>tarjeta.innerHTML=LISTA,800)"), /^CLIP New/),
    caso('a card that says nothing may have been charged', PAGINA("tarjeta.innerHTML='<mat-icon>play_circle</mat-icon>'"), /^incierto: (?!.*play_circle)/)
  ]);
});

test('«Abrir Flow» while a clip is being made does not take its download away', {skip: !exe, timeout: 180_000}, async () => {
  const {chromium} = await import('playwright-core');
  const {createServer} = await import('node:net');
  const puerto = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => r(port)); }); });
  const contexto = await chromium.launchPersistentContext(mkdtempSync(join(dir, 'perfil-')), {executablePath: exe, headless: true, args: [`--remote-debugging-port=${puerto}`]});
  try {
    await contexto.route('**/*', (r) => r.fulfill({contentType: 'text/html', body: PAGINA("tarjeta.textContent='12%';setTimeout(()=>tarjeta.innerHTML=LISTA,1500)")}));
    const nav = Object.assign(new NavegadorFlow(dir, {responde: async () => true}), {asegurar: async () => puerto});
    const destino = join(dir, 'mirado.mp4');
    let mirado;
    const alAvanzar = (p) => { if (p === 'generando') mirado = nav.mostrar(puerto); };
    await nav.generar({id: 'cuenta-1', saldo: {creditos: 970, leido: Date.now()}}, {prompt: 'New', formato: 'vertical', segundos: 5, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 15}, {destino, alAvanzar, tiempos: {...rapido, sinAvance: 5000}});
    await mirado;
    assert.equal(readFileSync(destino, 'utf8').trim(), 'CLIP New 9:16 5 0');
  } finally { await contexto.close(); }
});

test('closing the Flow window halfway counts as possibly charged, not as a refused prompt', {skip: !exe, timeout: 180_000}, async () => {
  await conPagina(PAGINA("tarjeta.textContent='12%'"), async (page) => {
    const alAvanzar = (p) => { if (p === 'generando') setTimeout(() => page.close(), 150); };
    await assert.rejects(generarEnPagina(page, {prompt: 'x', formato: 'vertical', segundos: 8, resolucion: '720p', modelo: 'Omni 1.2 Flash', topeCreditos: 24}, {destino: join(dir, 'no.mp4'), alAvanzar, tiempos: rapido}), (e) => e.motivo === 'incierto' && /ventana/.test(e.message));
  });
});

test('the models of the account are read from Flow with their price and lengths, and any of them can be used', {skip: !exe, timeout: 180_000}, async () => {
  await conPagina(PAGINA(), async (page) => {
    const {modelos, proyecto} = await leerModelosEnPagina(page, {tiempos: rapido});
    assert.equal(proyecto, `${URL_FLOW}project/p1`);
    assert.deepEqual(modelos, [
      {nombre: 'Omni 1.2 Flash', creditos: 24, segundos: 8, duraciones: null, minimo: 3, maximo: 15, resoluciones: ['360p', '720p']},
      {nombre: 'Veo 3.1 - Lite [Lower Priority]', creditos: 0, segundos: 8, duraciones: [4, 6, 8], minimo: null, maximo: null, resoluciones: []},
      {nombre: 'Veo 3.1 - Lite', creditos: 10, segundos: null, duraciones: null, minimo: null, maximo: null, resoluciones: []}
    ]);
    const destino = join(dir, 'veo.mp4');
    const r = await generarEnPagina(page, {prompt: 'Rain', formato: 'vertical', segundos: 8, resolucion: '720p', modelo: 'Veo 3.1 - Lite', topeCreditos: 10}, {destino, proyecto, tiempos: rapido});
    assert.equal(r.creditos, 10);
    assert.equal(readFileSync(destino, 'utf8').trim(), 'CLIP Rain 9:16 8 0 veo', 'not the lower priority one, whose name starts the same');
    await generarEnPagina(page, {prompt: 'Snow', formato: 'vertical', segundos: 6, resolucion: '720p', modelo: 'Veo 3.1 - Lite [Lower Priority]', topeCreditos: 0}, {destino, proyecto, tiempos: rapido});
    assert.equal(readFileSync(destino, 'utf8').trim(), 'CLIP Snow 9:16 6 0 espera', 'a model with its lengths as buttons');
    const chico = await generarEnPagina(page, {prompt: 'Fog', formato: 'vertical', segundos: 3, resolucion: '360p', modelo: 'Omni 1.2 Flash', topeCreditos: 3}, {destino, proyecto, tiempos: rapido});
    assert.equal(chico.creditos, 3, 'the cheapest clip: 360p has an information icon next to its name');
    await assert.rejects(generarEnPagina(page, {prompt: 'x', formato: 'vertical', segundos: 8, resolucion: '720p', modelo: 'Veo 9', topeCreditos: 10}, {destino, proyecto, tiempos: rapido}), (e) => e.motivo === 'interfaz' && /Veo 9/.test(e.message));
  });
});
