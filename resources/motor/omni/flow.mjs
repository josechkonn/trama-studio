// Google Flow with the user's own accounts. Flow has no public API, so TRAMA works on its page in a normal, visible
// browser window with one profile per account; the user signs in there and TRAMA never sees the password.
// Two rules: the browser never hides what it is, and a notice of unusual activity stops the work instead of dodging it.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { navegadoresSistema } from '../plataforma.mjs';
import { modeloConocido } from './costos.mjs';
import { ErrorOmni } from './errores.mjs';

export const URL_FLOW = 'https://flow.google.com/';
const PUERTO = 'puerto-trama';
const DIA = 86_400_000;
const INACTIVA = 3 * 60_000;
// `firme`: how long the price must stay the same right before sending. `permiso`: how long a notice of Flow waits for the user.
const TIEMPOS = { control: 15_000, asienta: 600, firme: 3000, permiso: 3 * 60_000, aparece: 60_000, sinAvance: 90_000, termina: 10 * 60_000, subida: 3 * 60_000, descarga: 5 * 60_000 };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Every control of the page the driver touches. When Google changes Flow, this is the only place to fix.
const conIcono = (nombre, dentro = '') => `${dentro}button:has(mat-icon:text-is("${nombre}"))`;
const CAJA = '.base-prompt-box ';
const UI = {
  cuenta: '.header-user-button',
  creditos: 'mat-icon:text-is("movie_filter_auto")',
  cerrarCuenta: conIcono('close', '[role=dialog] '),
  proyectos: '[role=tab]:has(mat-icon:text-is("grid_view"))',
  nuevoProyecto: '.projects-grid-new-project-button',
  cerrarAgente: conIcono('right_panel_close', 'flow-agent-panel '),
  agenteEncendido: 'flow-agent-mode-switch button[aria-pressed="true"]:visible',
  texto: `${CAJA}[role=textbox]`,
  ajustes: `${CAJA}button:has(mat-icon:text-matches("^crop_"))`,
  opcion: (icono) => `[role=radio]:has(mat-icon:text-is("${icono}"))`,
  modelos: conIcono('arrow_drop_down'),
  modelo: '[role=menuitem]:visible',
  adjuntar: conIcono('add', CAJA),
  huecos: `${CAJA}button.empty-chip`,
  puestos: conIcono('cancel', CAJA), // one per attached file; pressing it takes the file out
  subir: `.cdk-overlay-pane ${conIcono('upload')}`,
  // Flow lists a video without its extension and an image with it: the name alone, unique in each upload, finds both.
  subido: (nombre) => `.cdk-overlay-pane [role=option]:has-text("${basename(nombre, extname(nombre))}")`,
  enviar: conIcono('arrow_forward'),
  tarjeta: 'flow-tile-container',
  avisos: '[role=alert], [role=status], mat-snack-bar-container',
  dialogo: 'mat-dialog-container'
};
const FORMATO = { vertical: 'crop_9_16', horizontal: 'crop_16_9' };

const INUSUAL = /inusual|unusual|sospechos|suspicious|captcha|not a robot|no eres un robot/i;
const SIN_SALDO = /(cr[eé]dit)[^.]{0,60}(insuficient|insufficient|not enough|agotad|out of)|(insuficient|insufficient|not enough|no tienes suficientes|sin|out of)[^.]{0,30}cr[eé]dit/i;
const DESPACIO = /demasiad|too many|too quickly|m[aá]s tarde|try again later/i;
const NEGADO = /pol[ií]tica|polic(y|ies)|violat|infring|no se pud|no pud|couldn.t|could not|\bfailed\b|falló|\berror\b/i;

const numero = (s) => Number(s.replace(/[.,\s]/g, ''));
// In English Flow writes its name in the middle: «1,050 Google Flow credits».
const creditosEn = (texto) => { const m = String(texto).match(/(\d[\d.,]*)\s*(?:(?:google\s+)?(?:flow|ai)\s+)?(?:cr[eé]ditos?|credits?)\b/i); return m ? numero(m[1]) : null; };

const MESES = ['ene|jan', 'feb', 'mar', 'abr|apr', 'may', 'jun', 'jul', 'ago|aug', 'sep|set', 'oct', 'nov', 'dic|dec'];
// «el 19 ene» or «on Jan 19» → { mes, dia }; null when the text only gives an hour.
function diaDeTexto(texto) {
  for (const [mes, m] of MESES.entries()) {
    const r = texto.match(new RegExp(`(\\d{1,2})\\s+(?:de\\s+)?(?:${m})[a-z]*\\b|\\b(?:${m})[a-z]*\\.?\\s+(\\d{1,2})\\b`, 'i'));
    if (r) return { mes, dia: Number(r[1] || r[2]) };
  }
  return null;
}

/** { creditos, renueva } from the text of the account menu; null when it does not speak of credits. */
export function saldoDeTexto(texto, ahora = Date.now()) {
  const lineas = String(texto).split('\n');
  const i = lineas.findIndex((l) => creditosEn(l) !== null);
  if (i < 0) return null;
  const hora = lineas.slice(i).find((l) => /renu|refresh|renew|diari|daily|restable|reset/i.test(l) && /\d{1,2}:\d{2}/.test(l))?.match(/^(.*?)(\d{1,2}):(\d{2})\s*(?:([ap])\.?\s*m)?/i);
  let renueva = null;
  if (hora) {
    const d = new Date(ahora);
    const dia = diaDeTexto(hora[1]);
    if (dia) d.setMonth(dia.mes, dia.dia);
    d.setHours(hora[4] ? (Number(hora[2]) % 12) + (/p/i.test(hora[4]) ? 12 : 0) : Number(hora[2]), Number(hora[3]), 0, 0);
    if (d.getTime() <= ahora && !dia) d.setTime(d.getTime() + DIA);
    if (ahora - d.getTime() > 30 * DIA) d.setFullYear(d.getFullYear() + 1);
    renueva = d.getTime() > ahora ? d.getTime() : null; // it has just renewed: the next date is not known yet
  }
  return { creditos: creditosEn(lineas[i]), renueva };
}

const cambio = (que) => new ErrorOmni('interfaz', `No encontré ${que} en Flow (puede que Google haya cambiado la página). No se gastó nada.`);
const clic = (page, selector, que, { ultimo = false, tiempo = TIEMPOS.control } = {}) => {
  const l = page.locator(selector);
  return (ultimo ? l.last() : l.first()).click({ timeout: tiempo }).catch(() => { throw cambio(que); });
};
const leerAvisos = (page) => page.locator(UI.avisos).allInnerTexts().then((t) => t.map((x) => x.trim()).filter(Boolean).join(' · '), () => '');

function errorDeAviso(aviso) {
  const corto = aviso.replace(/\s+/g, ' ').trim().slice(0, 220);
  if (INUSUAL.test(aviso)) return new ErrorOmni('inusual', `Google avisó de actividad inusual en Flow: «${corto}». Paré todas las cuentas de Flow.`);
  if (SIN_SALDO.test(aviso)) return new ErrorOmni('saldo', `Flow dice que no quedan créditos: «${corto}».`);
  if (DESPACIO.test(aviso)) return new ErrorOmni('limite', `Flow pide esperar: «${corto}».`, { hasta: Date.now() + 30 * 60_000 });
  return new ErrorOmni('rechazo', `Flow no hizo el clip: «${corto}».`);
}

const fueraDeSesion = (url) => /^https:\/\/accounts\.google\.com\//.test(url) || /^https:\/\/flow\.google\.com\/about\b/.test(url);

async function ir(page, url) {
  try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 }); }
  catch (e) { throw new ErrorOmni('red', `Flow no cargó (${String(e.message).split('\n')[0]}). No se gastó nada.`); }
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  if (fueraDeSesion(page.url())) throw new ErrorOmni('sesion', 'La sesión de esta cuenta se cerró en Flow. Vuelve a conectarla en Opciones → Google Flow.');
}

/** { creditos, renueva, correo, plan } of the signed-in account, all read in its own menu. */
export async function leerSaldoEnPagina(page) {
  if (!page.url().startsWith(URL_FLOW)) await ir(page, URL_FLOW);
  const icono = page.locator(UI.creditos).first();
  if (!await icono.isVisible()) await clic(page, UI.cuenta, 'el menú de la cuenta');
  await icono.waitFor({ timeout: TIEMPOS.control }).catch(() => { throw cambio('los créditos de la cuenta'); });
  const texto = await icono.evaluate((el) => {
    let e = el;
    while (e.parentElement && e.parentElement !== document.body && !/\d+[\s\S]*\d{1,2}:\d{2}/.test(e.innerText)) e = e.parentElement;
    return e.innerText;
  });
  const etiqueta = await page.locator(UI.cuenta).first().getAttribute('aria-label').catch(() => '');
  // Every loose text of the panel: the email and, next to it, the badge of the plan (none on a free account).
  const sueltos = await icono.evaluate((el) => {
    let e = el;
    while (e.parentElement && e.parentElement !== document.body && !/@/.test(e.textContent)) e = e.parentElement;
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    const partes = [];
    while (w.nextNode()) partes.push(w.currentNode.textContent.trim());
    return partes.filter(Boolean);
  });
  const correo = [etiqueta || '', ...sueltos].join(' ').match(/[^\s@()<>]+@[^\s@()<>]+\.[a-z]{2,}/i)?.[0]?.toLowerCase() || null;
  const plan = sueltos.map((x) => x.match(/^(?:google\s+)?(?:ai\s+)?(plus|pro|ultra)$/i)?.[1]?.toLowerCase()).find(Boolean) || 'gratis';
  // The panel covers the page and Escape does not close it.
  const cerrar = page.locator(UI.cerrarCuenta).first();
  await (await cerrar.isVisible() ? cerrar.click({ timeout: TIEMPOS.control }) : page.keyboard.press('Escape')).catch(() => {});
  const saldo = saldoDeTexto(texto);
  if (!saldo) throw cambio('los créditos de la cuenta');
  return { ...saldo, correo, plan };
}

const segundosDeBarra = (barra) => barra.evaluate((el) => {
  let e = el;
  while (e.parentElement && !/\d+\s*s\b/.test(e.innerText)) e = e.parentElement;
  return Number(e.innerText.match(/(\d+)\s*s\b/)?.[1]);
});

/**
 * Some models offer their lengths as buttons, others as a slider (Omni) and others do not let choose (Veo 3.1 - Lite).
 * Without the control a known model should have, the clip would last whatever Flow remembers: nothing is sent.
 */
async function ponerSegundos(page, segundos, modelo, t) {
  const conocido = modeloConocido(modelo);
  const botones = page.getByRole('radio', { name: /^\d+\s*s\b/ });
  const barra = page.getByRole('slider').first();
  if (conocido?.duraciones?.length !== 1) await botones.first().or(barra).first().waitFor({ state: 'attached', timeout: t.control }).catch(() => { if (conocido) throw cambio('la duración'); });
  if (await botones.count()) return page.getByRole('radio', { name: new RegExp(`^${segundos}\\s*s\\b`) }).first().click({ timeout: t.control }).catch(() => { throw cambio(`cómo poner ${segundos} s`); });
  if (!await barra.count()) return undefined;
  await barra.focus({ timeout: t.control }).catch(() => { throw cambio('la duración'); });
  for (let i = 0; i < 20; i++) {
    const va = await segundosDeBarra(barra);
    if (va === segundos) return undefined;
    if (!Number.isFinite(va)) break;
    await page.keyboard.press(va < segundos ? 'ArrowRight' : 'ArrowLeft');
    await esperar(80);
  }
  throw cambio(`cómo poner ${segundos} s`);
}

/** Opens the list of models and returns the name of each one, in order, as the user reads it. */
async function abrirModelos(page, t) {
  await clic(page, UI.modelos, 'la lista de modelos', { tiempo: t.control });
  const filas = page.locator(UI.modelo);
  await filas.first().waitFor({ timeout: t.control }).catch(() => { throw cambio('la lista de modelos'); });
  const textos = await filas.evaluateAll((els) => els.map((el) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const partes = [];
    while (w.nextNode()) { const x = w.currentNode.textContent.trim(); if (x && !w.currentNode.parentElement.closest('mat-icon')) partes.push(x); }
    return partes;
  }));
  const nombres = [];
  for (const partes of textos) nombres.push(nombres.includes(partes[0]) ? partes.join(' ') : partes[0] || '');
  return nombres.map((n) => modeloConocido(n)?.nombre || n);
}

async function elegirModelo(page, nombre, t) {
  const nombres = await abrirModelos(page, t);
  const i = nombres.indexOf(nombre);
  if (i < 0) throw new ErrorOmni('interfaz', `Esta cuenta no muestra el modelo ${nombre} en Flow. Muestra: ${nombres.join(', ')}. No se gastó nada.`);
  await page.locator(UI.modelo).nth(i).click({ timeout: t.control }).catch(() => { throw cambio(`el modelo ${nombre}`); });
}

/** The cost Flow shows for what is configured, once it has not changed for `quieto` ms; null when it shows none or never settles. */
async function leerCoste(page, t, quieto = t.asienta) {
  const coste = () => page.locator('[role=radio]').first().evaluate((el) => {
    let e = el;
    while (e.parentElement && e.parentElement !== document.body && !/cr[eé]dit/i.test(e.innerText)) e = e.parentElement;
    return e.innerText;
  }).then(creditosEn);
  let ultimo = await coste();
  let desde = Date.now();
  const limite = desde + Math.max(10 * t.asienta, 4 * quieto);
  while (Date.now() < limite) {
    await esperar(t.asienta);
    const otro = await coste();
    if (otro !== ultimo) { ultimo = otro; desde = Date.now(); }
    else if (otro !== null && Date.now() - desde >= quieto) return otro;
  }
  return null;
}

/** Opens the project TRAMA works in, or a new one, ready to ask for clips. Returns its address. */
async function abrirProyecto(page, proyecto) {
  await ir(page, proyecto || URL_FLOW);
  if (!/\/project\//.test(page.url())) {
    await clic(page, UI.proyectos, 'la pestaña de proyectos');
    await clic(page, UI.nuevoProyecto, 'el botón de proyecto nuevo');
    await page.waitForURL(/\/project\//, { timeout: 30_000 }).catch(() => { throw new ErrorOmni('interfaz', 'Flow no abrió un proyecto. Si es la primera vez con esta cuenta, usa «Abrir Flow» y acepta su aviso. No se gastó nada.'); });
  }
  const caja = () => page.locator(UI.texto).first().waitFor({ timeout: 30_000 }).catch(() => { throw cambio('la caja de texto'); });
  await caja();
  // Some accounts open a project with Flow's agent, whose box has no video settings: without it the usual box comes back.
  // It has a side panel and, in the box, a switch; neither sends nor spends anything.
  const ajustes = page.locator(`${UI.ajustes}:visible`).first();
  const interruptor = page.locator(UI.agenteEncendido).first();
  const quitar = async (control, que) => {
    await control.click({ timeout: TIEMPOS.control }).catch(() => { throw cambio(que); });
    await control.waitFor({ state: 'hidden', timeout: TIEMPOS.control }).catch(() => { throw cambio(que); });
  };
  const panel = page.locator(UI.cerrarAgente).first();
  if (await panel.isVisible()) { await quitar(panel, 'cómo cerrar el panel del agente'); await caja(); }
  await ajustes.or(interruptor).first().waitFor({ timeout: 5000 }).catch(() => {}); // without either, the next step says what is missing
  if (await interruptor.isVisible()) await quitar(interruptor, 'cómo apagar el agente');
  return page.url().split('?')[0];
}

/**
 * The video models this account has in Flow, each with the price, lengths and sizes its controls show, so a model Google
 * adds tomorrow can be used without changing TRAMA. Nothing is generated. Returns { modelos, proyecto }.
 */
export async function leerModelosEnPagina(page, { proyecto = null, tiempos = {} } = {}) {
  const t = { ...TIEMPOS, control: 5000, ...tiempos };
  const suyo = await abrirProyecto(page, proyecto);
  await clic(page, UI.ajustes, 'los ajustes del video', { tiempo: t.control });
  await clic(page, UI.opcion('videocam'), 'la opción de video', { tiempo: t.control });
  await unResultado(page, t); // the price shown is for all the results asked for
  const modelos = [];
  const nombres = await abrirModelos(page, t);
  for (const [i, nombre] of nombres.entries()) {
    if (i) await abrirModelos(page, t);
    await page.locator(UI.modelo).nth(i).click({ timeout: t.control });
    const creditos = await leerCoste(page, t);
    const botones = (await page.locator('[role=radio]:visible').allInnerTexts()).map((x) => x.trim());
    const duraciones = botones.map((x) => Number(x.match(/^(\d+)\s*s\b/)?.[1])).filter(Boolean);
    const barra = page.getByRole('slider').first();
    const hayBarra = !duraciones.length && await barra.count() > 0;
    const marcada = Number((await page.locator('[role=radio][aria-checked=true]:visible').allInnerTexts()).map((x) => x.trim().match(/^(\d+)\s*s\b/)?.[1]).find(Boolean));
    const segundos = hayBarra ? await segundosDeBarra(barra) || null : marcada || duraciones.at(-1) || null;
    // The bar may count from 0 while it shows 3 s: what it shows now says how far apart both are.
    const [minimo, maximo] = hayBarra && segundos ? await barra.evaluate((el, s) => {
      const de = (atributo, campo) => Number(el.getAttribute(atributo) ?? el[campo]);
      const corre = s - de('aria-valuenow', 'value');
      return [de('aria-valuemin', 'min') + corre, de('aria-valuemax', 'max') + corre].map((v) => v || null);
    }, segundos) : [null, null];
    if (nombre) modelos.push({ nombre, creditos, segundos, duraciones: duraciones.length ? duraciones : null, minimo, maximo, resoluciones: botones.map((x) => x.match(/^(\d{3,4}p|4k)\b/i)?.[1]).filter(Boolean) });
  }
  await page.keyboard.press('Escape');
  return { modelos, proyecto: suyo };
}

const unResultado = (page, t) => page.getByRole('radio', { name: 'x1', exact: true }).click({ timeout: t.control }).catch(() => { throw cambio('la cantidad de resultados'); });

/** Sets video, format, model, resolution and length, and returns the cost Flow shows. */
async function configurar(page, p, t) {
  await clic(page, UI.ajustes, 'los ajustes del video', { tiempo: t.control });
  await clic(page, UI.opcion('videocam'), 'la opción de video', { tiempo: t.control });
  await clic(page, UI.opcion(p.primerCuadro ? 'crop_free' : 'chrome_extension'), 'el tipo de entrada', { tiempo: t.control });
  await clic(page, UI.opcion(FORMATO[p.formato] || FORMATO.vertical), 'el formato', { ultimo: true, tiempo: t.control });
  await unResultado(page, t);
  await elegirModelo(page, p.modelo, t);
  // A model with a single size does not show the choice.
  const tamano = page.getByRole('radio', { name: new RegExp(`^${p.resolucion}\\b`) });
  const unico = modeloConocido(p.modelo)?.resoluciones.length === 1 || (!modeloConocido(p.modelo) && p.resolucion === '720p' && !await tamano.count());
  if (!unico) await tamano.click({ timeout: t.control }).catch(() => { throw cambio(`la resolución ${p.resolucion}`); });
  // A retouch lasts what the take lasts: there is no length to choose.
  if (!p.video) await ponerSegundos(page, p.segundos, p.modelo, t);
  const creditos = await leerCoste(page, t);
  await page.keyboard.press('Escape');
  if (creditos === null) throw cambio('cuánto cuesta el clip');
  return creditos;
}

/** Uploads one file and puts it in the request; `puestos` is how many there must be once it is in. */
async function subirArchivo(page, boton, ruta, puestos, { t, alAvanzar }) {
  const nombre = basename(ruta);
  await boton.click({ timeout: TIEMPOS.control }).catch(() => { throw cambio('dónde adjuntar archivos'); });
  const [selector] = await Promise.all([page.waitForEvent('filechooser', { timeout: TIEMPOS.control }), page.locator(UI.subir).last().click({ timeout: TIEMPOS.control })]).catch(() => { throw cambio('el botón de subir'); });
  await selector.setFiles(ruta);
  const opcion = page.locator(UI.subido(nombre)).first();
  const dialogo = page.locator(UI.dialogo).first();
  let limite = Date.now() + t.subida;
  let preguntado = false;
  // The file is listed before it finishes uploading, and until then Flow ignores the click: insist until it is in place.
  while (Date.now() < limite) {
    const texto = await dialogo.innerText({ timeout: 300 }).catch(() => '');
    if (texto) {
      // Confirming the rights over an image or video belongs to the user, not to TRAMA: it waits for their answer.
      preguntado = true;
      alAvanzar('permiso');
      await dialogo.waitFor({ state: 'hidden', timeout: t.permiso }).catch(() => { throw new ErrorOmni('pedido', `Flow pide que confirmes algo antes de usar tu archivo: «${texto.replace(/\s+/g, ' ').slice(0, 160)}». Te dejé su ventana abierta: léelo, respóndelo tú y vuelve a pedir el clip. Con «Acepto» lo pregunta cada vez; con «Acepto. No volver a mostrar», solo una. No se gastó nada.`, { dejarAbierta: true }); });
      alAvanzar('preparando');
      limite = Date.now() + t.subida;
      continue;
    }
    if (await page.locator(UI.puestos).count() >= puestos) return;
    if (await opcion.isVisible()) await opcion.click({ timeout: 1000 }).catch(() => {});
    await esperar(300);
  }
  // After its notice, a file that does not get in is most likely the user saying no: no other source is asked for it.
  throw new ErrorOmni(preguntado ? 'pedido' : 'interfaz', `Flow no tomó «${nombre}»${await leerAvisos(page).then((a) => (a ? `: ${a}` : ''))}. No se gastó nada.`);
}

/** Takes out of the box the files and the text an earlier request may have left. */
async function vaciar(page, t) {
  const puestos = page.locator(UI.puestos);
  for (let i = 0; i < 10 && await puestos.count(); i++) await puestos.first().click({ timeout: 2000 }).catch(() => {});
  const caja = page.locator(UI.texto).first();
  if ((await caja.innerText()).trim()) { await caja.click({ timeout: t.control }); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.press('Backspace'); }
  if (await puestos.count() || (await caja.innerText()).trim()) throw cambio('cómo vaciar el pedido anterior');
}

async function adjuntar(page, p, opciones) {
  const archivos = p.primerCuadro ? [p.primerCuadro, p.ultimoCuadro].filter(Boolean) : [p.video, ...(p.referencias || [])].filter(Boolean);
  if (!archivos.length) return;
  // Flow keeps every file ever uploaded: with a name of its own, an older version of the take is never the one picked.
  const copias = mkdtempSync(join(tmpdir(), 'trama-flow-'));
  try {
    for (const [i, ruta] of archivos.entries()) {
      const copia = join(copias, `${Date.now().toString(36)}${i}-${basename(ruta)}`);
      copyFileSync(ruta, copia);
      await subirArchivo(page, page.locator(p.primerCuadro ? UI.huecos : UI.adjuntar).first(), copia, i + 1, opciones);
    }
  } finally { try { rmSync(copias, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
}

/** The cost of the whole request, files and text included, right before sending it. */
async function costeFinal(page, t) {
  await clic(page, UI.ajustes, 'los ajustes del video', { tiempo: t.control });
  await page.locator(UI.opcion('videocam')).first().waitFor({ timeout: t.control }).catch(() => { throw cambio('los ajustes del video'); });
  const creditos = await leerCoste(page, t, t.firme);
  await page.keyboard.press('Escape');
  if (creditos === null) throw cambio('cuánto cuesta el clip');
  return creditos;
}

/** Waits for the new card. It ends with the clip ready or with an ErrorOmni that says what Flow answered. */
/**
 * The clips of the project, newest first, as { texto, avanza, medio, hecha }. The text leaves out the icons, whose names are
 * text too, and includes what only shows with the mouse over the card: it does not change because of the pointer.
 */
const leerTarjetas = (page) => page.locator(UI.tarjeta).evaluateAll((tarjetas) => tarjetas.map((x) => {
  const iconos = [...x.querySelectorAll('mat-icon')].map((m) => m.textContent.trim());
  const nodos = document.createTreeWalker(x, NodeFilter.SHOW_TEXT);
  let texto = '';
  while (nodos.nextNode()) if (!nodos.currentNode.parentElement.closest('mat-icon')) texto += ` ${nodos.currentNode.data}`;
  texto = texto.replace(/\s+/g, ' ').trim();
  const avanza = /\d+\s*%/.test(texto);
  const medio = iconos.some((n) => /^play_(circle|arrow)$/.test(n)) && [...x.querySelectorAll('img, video')].some((m) => (m.tagName === 'IMG' ? m.naturalWidth : m.readyState) > 0);
  return { texto, avanza, medio, hecha: medio && !avanza && iconos.includes('download') };
})).catch(() => []);

async function esperarClip(page, antes, t) {
  const inicio = Date.now();
  let movido = inicio;
  let previo = '';
  let nuevo = false;
  for (;;) {
    if (page.isClosed()) throw new ErrorOmni('incierto', 'La ventana de Flow se cerró mientras se hacía el clip. Puede haberse cobrado: míralo con «Abrir Flow» antes de repetirlo.');
    const aviso = await leerAvisos(page);
    if (aviso && (INUSUAL.test(aviso) || SIN_SALDO.test(aviso) || DESPACIO.test(aviso))) throw errorDeAviso(aviso);
    const ahora = await leerTarjetas(page);
    const clip = ahora[0] || { texto: '' };
    // The new clip pushes the others down. The count alone is not enough: Flow only draws the cards that fit in the window.
    nuevo ||= ahora.length > antes.length || (ahora.length > 1 && clip.texto !== antes[0]?.texto && ahora[1].texto === antes[0]?.texto);
    if (nuevo && clip.hecha) return;
    const estado = JSON.stringify([nuevo, clip]);
    if (estado !== previo) { movido = Date.now(); previo = estado; }
    const quieto = Date.now() - movido;
    if (!nuevo && quieto > t.aparece) throw aviso ? errorDeAviso(aviso) : new ErrorOmni('incierto', 'Envié el pedido y Flow no mostró el clip. Puede haberse cobrado: míralo con «Abrir Flow» antes de repetirlo.');
    if (nuevo && quieto > t.sinAvance) {
      if (clip.avanza) throw new ErrorOmni('incierto', 'Flow dejó de avanzar a mitad del clip. Míralo con «Abrir Flow» antes de repetirlo.');
      if (clip.medio) return; // it looks finished: the download has the last word
      if ([NEGADO, INUSUAL, SIN_SALDO, DESPACIO].some((r) => r.test(clip.texto))) throw errorDeAviso(clip.texto);
      throw new ErrorOmni('incierto', `Flow no terminó el clip ni dijo por qué${clip.texto ? ` («${clip.texto.slice(0, 120)}»)` : ''}. Puede haberse cobrado: míralo con «Abrir Flow» antes de repetirlo.`);
    }
    if (Date.now() - inicio > t.termina) throw new ErrorOmni('incierto', 'Flow tardó más de 10 minutos. Míralo con «Abrir Flow» antes de repetirlo.');
    await esperar(Math.min(1000, t.aparece / 5));
  }
}

/** Saves a finished clip. Flow also offers a GIF and an enlarged copy: what was asked and paid for is the original. */
export async function descargarClip(page, tarjeta, { resolucion, destino, t = TIEMPOS }) {
  const opciones = page.getByRole('menuitem');
  // The menu sometimes does not open or closes by itself. The clip is already paid and downloading it is free: try again.
  for (let intento = 1; ; intento++) {
    try {
      await tarjeta.click({ button: 'right', timeout: t.control });
      await opciones.filter({ has: page.locator('mat-icon:text-is("download")') }).first().click({ timeout: t.control });
      const original = opciones.filter({ hasText: new RegExp(`original|^\\s*${resolucion}`, 'i') }).first();
      await original.waitFor({ timeout: t.control });
      const [bajada] = await Promise.all([page.waitForEvent('download', { timeout: t.descarga }), original.click({ timeout: t.control })]);
      return await bajada.saveAs(destino);
    } catch (e) {
      if (intento === 3 || page.isClosed()) throw e;
      await page.keyboard.press('Escape').catch(() => {});
      await esperar(t.asienta);
    }
  }
}

/**
 * One clip on an open page: configure, read the price, attach, send, wait and download to `destino`.
 * Nothing is sent when it costs more than `pedido.topeCreditos`. Returns { creditos, proyecto }.
 */
export async function generarEnPagina(page, pedido, { destino, proyecto = null, alAvanzar = () => {}, tiempos = {} } = {}) {
  const t = { ...TIEMPOS, ...tiempos };
  alAvanzar('preparando');
  const suyo = await abrirProyecto(page, proyecto);
  await vaciar(page, t);
  let creditos = await configurar(page, pedido, t);
  const cabe = () => { if (creditos > pedido.topeCreditos) throw new ErrorOmni('pedido', `Flow pide ${creditos} créditos y lo previsto eran ${pedido.topeCreditos}. No lo envié.`); };
  // Without the take in place, Flow prices a retouch by the length of its last clip: only the final price counts.
  if (!pedido.video) cabe();
  await adjuntar(page, pedido, { t, alAvanzar });

  await page.locator(UI.texto).first().click({ timeout: TIEMPOS.control });
  await page.keyboard.insertText(pedido.prompt.replace(/\s+/g, ' ').trim());
  creditos = await costeFinal(page, t);
  cabe();
  const antes = await leerTarjetas(page);
  await clic(page, UI.enviar, 'el botón de enviar', { ultimo: true });
  alAvanzar('generando');
  await esperarClip(page, antes, t);

  alAvanzar('descargando');
  try {
    await descargarClip(page, page.locator(UI.tarjeta).first(), { resolucion: pedido.resolucion, destino, t });
  } catch (e) {
    throw new ErrorOmni('incierto', `El clip está hecho en Flow (${creditos} créditos) pero no pude descargarlo (${String(e.message).split('\n')[0]}). Bájalo con «Abrir Flow»; no lo repito.`);
  }
  return { creditos, proyecto: suyo };
}

const puertoLibreDefecto = () => new Promise((ok, mal) => {
  const s = createServer();
  s.once('error', mal);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

/** One browser window per account, each with its own profile in TRAMA's data folder. */
export class NavegadorFlow {
  constructor(appSupport, { ejecutable, lanzar, responde, puertoLibre = puertoLibreDefecto, plataforma = process.platform } = {}) {
    this.raiz = join(appSupport, 'data', 'omni', 'perfiles');
    this.ejecutable = ejecutable || (() => navegadoresSistema().find((p) => existsSync(p)));
    this.lanzar = lanzar || ((cmd, args) => spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref());
    this.responde = responde || ((puerto) => fetch(`http://127.0.0.1:${puerto}/json/version`).then((r) => r.ok, () => false));
    this.puertoLibre = puertoLibre;
    this.plataforma = plataforma;
    this.turno = Promise.resolve();
    this.ocupado = false;
    this.cierres = new Map(); // account id → timer that closes the window TRAMA opened
    this.avisos = new Set(); // accounts whose window waits for the user to answer a notice of Flow
  }

  perfil(id) {
    if (!/^[a-z0-9-]{3,40}$/i.test(String(id))) throw new Error('Id de cuenta no válido.');
    return join(this.raiz, id);
  }

  puerto(id) { try { return Number(readFileSync(join(this.perfil(id), PUERTO), 'utf8')) || 0; } catch { return 0; } }

  /** Opens the window of the account if it is closed and returns its local port. */
  async asegurar(cuenta, { alFrente = false } = {}) {
    // The user asked to see it: from now on they close it.
    if (alFrente) { clearTimeout(this.cierres.get(cuenta.id)); this.cierres.delete(cuenta.id); }
    const previo = this.puerto(cuenta.id);
    if (previo && await this.responde(previo)) {
      if (alFrente) await this.mostrar(previo);
      return previo;
    }
    const exe = this.ejecutable();
    if (!exe) throw new ErrorOmni('interfaz', 'Para usar Google Flow hace falta Google Chrome (o Edge o Brave) instalado.');
    const perfil = this.perfil(cuenta.id);
    mkdirSync(perfil, { recursive: true });
    const puerto = await this.puertoLibre();
    writeFileSync(join(perfil, PUERTO), String(puerto));
    const args = [`--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', URL_FLOW];
    // On macOS «-g» leaves the window behind the user's work: visible, without taking the focus.
    if (this.plataforma === 'darwin') this.lanzar('open', [alFrente ? '-na' : '-gna', exe.replace(/\/Contents\/MacOS\/[^/]+$/, ''), '--args', ...args]);
    else this.lanzar(exe, args);
    for (let i = 0; i < 40; i++) { if (await this.responde(puerto)) return puerto; await esperar(500); }
    throw new ErrorOmni('interfaz', 'El navegador de Flow no abrió. No se gastó nada.');
  }

  /** Runs `fn(page)` in the account's window, one at a time: two jobs on the same page would mix. */
  con(cuenta, fn) {
    const turno = this.turno.then(async () => {
      this.ocupado = true;
      try { return await this.usar(cuenta, fn); } finally { this.ocupado = false; }
    });
    this.turno = turno.catch(() => {});
    return turno;
  }

  async usar(cuenta, fn) {
    clearTimeout(this.cierres.get(cuenta.id));
    const abierta = await this.responde(this.puerto(cuenta.id));
    if (!abierta) this.cierres.set(cuenta.id, null); // opened by TRAMA: TRAMA closes it
    const browser = await this.conectar(await this.asegurar(cuenta)).catch((e) => {
      if (e instanceof ErrorOmni) throw e;
      throw new ErrorOmni('interfaz', 'La ventana de Flow no responde. Mira si pide algo, ciérrala y vuelve a abrirla con «Abrir Flow». No se gastó nada.');
    });
    try {
      const contexto = browser.contexts()[0];
      const page = contexto.pages().find((p) => p.url().startsWith(URL_FLOW)) || await contexto.newPage();
      // Another job would load the page again and wipe the notice the user was asked to answer.
      if (this.avisos.has(cuenta.id) && await page.locator(UI.dialogo).first().isVisible()) throw new ErrorOmni('pedido', 'Flow sigue esperando que respondas su aviso en la ventana de esta cuenta. No se gastó nada.');
      this.avisos.delete(cuenta.id);
      return await fn(page).catch((e) => {
        if (e.dejarAbierta) { this.cierres.delete(cuenta.id); this.avisos.add(cuenta.id); } // from now on the window is theirs
        throw e;
      });
    } finally {
      await browser.close().catch(() => {});
      if (this.cierres.has(cuenta.id)) this.cierres.set(cuenta.id, setTimeout(() => void this.cerrar(cuenta.id), INACTIVA).unref());
    }
  }

  async conectar(puerto) {
    const { chromium } = await import('playwright-core');
    return chromium.connectOverCDP(`http://127.0.0.1:${puerto}`, { timeout: 20_000 });
  }

  async cerrar(id) {
    clearTimeout(this.cierres.get(id));
    this.cierres.delete(id);
    const puerto = this.puerto(id);
    if (!puerto || !await this.responde(puerto)) return;
    const browser = await this.conectar(puerto).catch(() => null);
    await browser?.newBrowserCDPSession().then((c) => c.send('Browser.close')).catch(() => {});
    await browser?.close().catch(() => {});
  }

  /** Closes the window of a removed account and deletes its profile, with its Google session. */
  async olvidar(id) {
    const perfil = this.perfil(id);
    await this.cerrar(id);
    await esperar(800);
    rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 });
  }

  /** Whether the user already finished signing in, looking only at the address of the open tabs. */
  async conSesion(cuenta) {
    const paginas = await fetch(`http://127.0.0.1:${this.puerto(cuenta.id)}/json/list`).then((r) => r.json(), () => null);
    if (!paginas) return null;
    // Until Flow answers, the tab already has its address but no title of its own: it may still send the user to sign in.
    return paginas.some((p) => p.type === 'page' && p.url.startsWith(URL_FLOW) && !fueraDeSesion(p.url) && p.title && !/^(https?:\/\/)?flow\.google\.com/.test(p.title));
  }

  /** Brings the window forward without connecting to it: a second connection takes over the downloads of the clip in progress. */
  async mostrar(puerto) {
    const paginas = await fetch(`http://127.0.0.1:${puerto}/json/list`).then((r) => r.json()).catch(() => []);
    const suya = paginas.find((p) => p.type === 'page' && p.url.startsWith(URL_FLOW)) || paginas.find((p) => p.type === 'page');
    if (suya) await fetch(`http://127.0.0.1:${puerto}/json/activate/${suya.id}`).catch(() => {});
  }

  /** The balance and, when asked, the models of the account. Not being able to read the models does not lose the balance. */
  leerSaldo(cuenta, { conModelos = false } = {}) {
    return this.con(cuenta, async (page) => {
      const saldo = await leerSaldoEnPagina(page);
      const m = conModelos ? await leerModelosEnPagina(page, { proyecto: cuenta.proyectoFlow || null }).catch((e) => ({ avisoModelos: e.message, proyecto: /\/project\//.test(page.url()) ? page.url().split('?')[0] : null })) : {};
      return { ...saldo, ...m };
    });
  }
  generar(cuenta, pedido, opciones) {
    return this.con(cuenta, async (page) => {
      // With an old balance it is not known whether the account can pay: read it before preparing anything.
      const saldo = cuenta.saldo?.leido > Date.now() - DIA ? null : await leerSaldoEnPagina(page).catch(() => null);
      if (saldo && saldo.creditos < pedido.topeCreditos) throw new ErrorOmni('saldo', `Quedan ${saldo.creditos} créditos y el clip pide ${pedido.topeCreditos}. No se gastó nada.`);
      // A notice only the user can answer: they have to see it.
      const alAvanzar = (paso) => { if (paso === 'permiso') void this.mostrar(this.puerto(cuenta.id)); opciones.alAvanzar?.(paso); };
      const r = await generarEnPagina(page, pedido, { ...opciones, alAvanzar, proyecto: cuenta.proyectoFlow || null });
      return { ...r, saldo: await leerSaldoEnPagina(page).catch(() => null) };
    });
  }
}
