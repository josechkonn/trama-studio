/**
 * Leaves a video ready to publish in the page of each network, with the session of the user: the file loaded and the text
 * written. The last button is always pressed by the user, never from here.
 */
const LISTA = 'El video y el texto están puestos. Revísalos en la ventana y pulsa Publicar.';

/** By path, through the browser itself: the file is never copied, whatever its size. */
async function cargarArchivo(page, campo, ruta) {
  const cdp = await page.context().newCDPSession(page);
  const marca = `trama-${Date.now()}`;
  try {
    await campo.evaluate((el, m) => el.setAttribute('data-trama', m), marca);
    const { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-trama="${marca}"]')` });
    await cdp.send('DOM.setFileInputFiles', { files: [ruta], objectId: result.objectId });
  } finally { await cdp.detach().catch(() => {}); }
}

async function escribirTexto(page, editor, texto) {
  await editor.click({ timeout: 5000 });
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(texto);
}

const visible = (locator, timeout) => locator.waitFor({ state: 'visible', timeout }).then(() => true, () => false);
/** The first of the two that appears: the page is ready, or it asks to sign in. */
const primero = async (page, listo, sesion, timeout) => {
  for (const fin = Date.now() + timeout; Date.now() < fin; await page.waitForTimeout(400)) {
    if (await sesion()) return 'sesion';
    if (await listo()) return 'listo';
  }
  return 'tarde';
};

/** Buttons are looked for by their label, in Spanish and in English. */
const boton = (page, es, en) => page.getByRole('button', { name: new RegExp(`^(${es}|${en})$`, 'i') }).first();
const icono = (page, ...nombres) => page.locator(nombres.map((n) => `svg[aria-label="${n}"]`).join(', ')).first();

/**
 * TikTok covers the form with offers to change settings of the account, always declined because they are the user's
 * decision, and with tours of new features. The "Cancel" outside a dialog would stop the upload: never pressed.
 */
async function escribirTrasAvisos(page, editor, texto) {
  const rechazar = page.locator('[role="dialog"], [class*="TUXModal"]').getByRole('button', { name: /^(Cancel|Cancelar|Not now|Ahora no)$/i }).first();
  const cerrar = boton(page, 'Entendido', 'Got it');
  for (let intento = 0; intento < 5; intento++) {
    for (const aviso of [rechazar, cerrar]) {
      if (await aviso.isVisible()) { await aviso.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500); }
    }
    if (await escribirTexto(page, editor, texto).then(() => true, () => false)) return true;
  }
  return false;
}

async function tiktok(page, { video, texto, espera }) {
  const campo = page.locator('input[type="file"]').first();
  const llego = await primero(page, () => campo.count(), async () => /\/login/.test(page.url()), espera);
  if (llego !== 'listo') return { estado: llego };
  await cargarArchivo(page, campo, video);
  const editor = page.locator('[contenteditable="true"]').first();
  if (!(await visible(editor, espera * 2))) return { estado: 'parcial', mensaje: 'El video se está cargando. Pega el texto cuando aparezca el formulario.' };
  // TikTok fills the text with the name of the file a moment after showing the form.
  await page.waitForTimeout(1500);
  if (!(await escribirTrasAvisos(page, editor, texto))) return { estado: 'parcial', mensaje: 'El video está cargado, pero TikTok muestra un aviso encima. Ciérralo y pega el texto.' };
  return { estado: 'lista', mensaje: LISTA };
}

async function instagram(page, { video, texto, espera }) {
  const crear = icono(page, 'New post', 'Nueva publicación', 'Create', 'Crear');
  const llego = await primero(page, () => crear.isVisible(), async () => /\/accounts\/login/.test(page.url()) || await page.locator('input[type="password"]').first().isVisible(), espera);
  if (llego !== 'listo') return { estado: llego };
  await crear.click();
  const campo = page.locator('[role="dialog"] input[type="file"]').first();
  const opcion = page.getByText(/^(Post|Publicación)$/).first();
  // With some accounts the button opens a menu first.
  if (await primero(page, () => campo.count(), () => opcion.isVisible(), 5000) === 'sesion') await opcion.click();
  if (!(await campo.waitFor({ state: 'attached', timeout: espera }).then(() => true, () => false))) return { estado: 'parcial', mensaje: 'Pulsa Crear en Instagram y elige el video: su ruta y el texto están copiados en TRAMA.' };
  await cargarArchivo(page, campo, video);

  const recorte = icono(page, 'Select crop', 'Seleccionar recorte');
  if (!(await visible(recorte, espera))) return { estado: 'parcial', mensaje: 'El video está cargado. Elige el recorte original, avanza y pega el texto.' };
  await recorte.click();
  const original = page.getByText(/^Original$/).first();
  // Without this Instagram cuts vertical videos to a square.
  if (!(await visible(original, 4000))) return { estado: 'parcial', mensaje: 'El video está cargado. Elige el recorte original, avanza y pega el texto.' };
  await original.click();

  const editor = page.locator('[role="dialog"] [contenteditable="true"]').first();
  for (let paso = 0; paso < 2 && !(await editor.isVisible()); paso++) {
    const siguiente = boton(page, 'Siguiente', 'Next');
    if (!(await visible(siguiente, espera))) break;
    await siguiente.click();
    await page.waitForTimeout(1200);
  }
  if (!(await visible(editor, espera))) return { estado: 'parcial', mensaje: 'El video está cargado. Avanza hasta el texto y pégalo.' };
  await escribirTexto(page, editor, texto);
  return { estado: 'lista', mensaje: LISTA.replace('Publicar', 'Compartir') };
}

export const REDES = {
  tiktok: { nombre: 'TikTok', url: 'https://www.tiktok.com/tiktokstudio/upload', maximo: 2200, preparar: tiktok },
  instagram: { nombre: 'Instagram', url: 'https://www.instagram.com/', maximo: 2200, preparar: instagram }
};

export async function prepararPublicacion({ browser, red, video, texto = '', espera = 30000, url }) {
  const r = REDES[red];
  const page = await browser.contexts()[0].newPage();
  await page.goto(url || r.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.bringToFront();
  const res = await r.preparar(page, { video, texto, espera });
  if (res.estado === 'sesion') return { ...res, mensaje: `Inicia sesión en ${r.nombre} en la ventana que se abrió y vuelve a pulsar Preparar.` };
  if (res.estado === 'tarde') return { ...res, mensaje: `${r.nombre} tardó demasiado en responder. Vuelve a intentarlo.` };
  return res;
}
