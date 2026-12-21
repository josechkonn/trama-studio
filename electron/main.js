import { app, BrowserWindow, shell, ipcMain, dialog, Menu } from 'electron';
import os from 'node:os';
import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { iniciarNavegadorVoz, vincularVentanaNavegadorVoz } from './navegador-voz.js';
import { independizarDeFocal } from './independizar.js';
import electronUpdater from 'electron-updater';
import { crearActualizador } from './actualizador.js';
import { appDataDir, archivoPreferenciasAlmacenamiento, exportarBinarios, prepararPath } from '../resources/motor/plataforma.mjs';

// Usual tool folders of each OS (Homebrew, ~/.local/bin, the app's bundled bin dir) go before the system PATH.
prepararPath();
exportarBinarios();

// Los datos de TRAMA pueden vivir en un disco externo (enlazados desde la carpeta de datos de la app y la carpeta de
// trabajo elegida en Opciones). Si ese disco no está conectado, se avisa en vez de arrancar sin datos.
{
  const appData = dirname(appDataDir());
  const enlaces = [join(appData, 'TRAMA Studio'), join(appData, 'trama-studio')];
  let raizTrabajo = '';
  try { raizTrabajo = JSON.parse(readFileSync(archivoPreferenciasAlmacenamiento(), 'utf8')).rootPath || ''; } catch {}
  const faltante = enlaces.find(p => { try { return lstatSync(p).isSymbolicLink() && !existsSync(p); } catch { return false; } })
    || (/^\/Volumes\/[^/]+/.test(raizTrabajo) && !existsSync(raizTrabajo.match(/^\/Volumes\/[^/]+/)[0]) ? raizTrabajo : null);
  if (faltante) {
    let disco = 'externo';
    try { disco = (faltante.startsWith('/Volumes/') ? faltante : readlinkSync(faltante)).split('/')[2] || disco; } catch {}
    dialog.showErrorBox('Conecta el disco ' + disco, `Tus proyectos y datos de TRAMA Studio están en el disco «${disco}». Conéctalo y vuelve a abrir la app.`);
    app.exit(1);
    process.exit(1);
  }
}

// Keep existing preferences and sessions after the product rename.
app.setPath('userData', join(app.getPath('appData'), 'trama-studio'));

// Asegurar instancia única para evitar bucles de apertura
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let mainWindow = null;
const PORT = process.env.PORT || 4949;

// Iniciar el backend Express directamente en el proceso principal de Node
// (Sin spawn de child_process externo para eliminar cualquier riesgo de bucle)
try {
  await import('../server.mjs');
  console.log('TRAMA backend initialized inside Electron main process.');
} catch (err) {
  console.error('Error importing server.mjs:', err);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 520,
    backgroundColor: '#101012',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true
    },
    show: false
  });

  const isDev = process.env.NODE_ENV === 'development' && !!process.env.VITE_DEV_SERVER_URL;
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    // Servido por el backend (mismo origen localhost) para pasar su filtro de orígenes; file:// sería Origin null.
    mainWindow.loadURL(`http://localhost:${PORT}/`);
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Right click: copy what is selected, paste into fields.
  mainWindow.webContents.on('context-menu', (_e, p) => {
    const items = [];
    if (p.isEditable) items.push({ role: 'cut', label: 'Cortar', enabled: Boolean(p.selectionText) });
    if (p.selectionText) items.push({ role: 'copy', label: 'Copiar' });
    if (p.isEditable) items.push({ role: 'paste', label: 'Pegar' });
    if (p.isEditable || p.selectionText) items.push({ type: 'separator' }, { role: 'selectAll', label: 'Seleccionar todo' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: mainWindow });
  });

  // Never leave the studio page: a dropped file or a stray link would replace the whole interface.
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) e.preventDefault();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Si el proceso de la página se cae (memoria, GPU) la ventana quedaría en negro: se recarga sola.
  mainWindow.webContents.on('render-process-gone', (_e, detalles) => {
    console.error('[TRAMA] La interfaz se cayó:', detalles.reason, detalles.exitCode);
    if (detalles.reason !== 'clean-exit') setTimeout(() => mainWindow?.webContents.reload(), 500);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  vincularVentanaNavegadorVoz(mainWindow);
}

// IPC para selección nativa de carpetas en macOS
ipcMain.handle('select-directory', async (event, defaultPath) => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    title: 'Seleccionar Carpeta para Videos y Recursos de TRAMA Studio',
    defaultPath: defaultPath || app.getPath('movies'),
    buttonLabel: 'Seleccionar Carpeta'
  });
  if (!result.canceled && result.filePaths && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});

ipcMain.handle('select-media', async (_event, kind) => {
  if (!mainWindow) return null;
  const extensions = kind === 'audio' ? ['wav','mp3','m4a','aac','ogg'] : kind === 'video' ? ['mp4','mov','webm'] : ['png','jpg','jpeg','webp'];
  const result = await dialog.showOpenDialog(mainWindow, { properties:['openFile'], title:'Añadir archivo al montaje', filters:[{name:kind === 'audio' ? 'Audio' : kind === 'video' ? 'Video' : 'Imagen', extensions}] });
  return result.canceled ? null : result.filePaths[0] || null;
});

// Pick an installed app (e.g. VoiceStudio): the .app bundle on macOS, the .exe on Windows, an AppImage or
// executable on Linux. On macOS openFile accepts .app bundles; elsewhere files and folders cannot be mixed.
ipcMain.handle('select-app', async (_event, { titulo = 'Buscar aplicación', nombre = 'Aplicación' } = {}) => {
  if (!mainWindow) return null;
  const filtros = process.platform === 'win32'
    ? [{ name: nombre, extensions: ['exe'] }]
    : process.platform === 'darwin'
      ? [{ name: nombre, extensions: ['app'] }]
      : [];
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    title: titulo,
    defaultPath: process.platform === 'darwin' ? '/Applications' : app.getPath('home'),
    filters: filtros
  });
  return result.canceled ? null : result.filePaths[0] || null;
});

// Open a web page in the default browser (https only).
ipcMain.handle('open-external', async (_event, url) => {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return false;
  await shell.openExternal(url);
  return true;
});

// IPC para abrir cualquier carpeta o archivo en Finder
ipcMain.handle('open-path', async (event, folderPath) => {
  if (folderPath) {
    await shell.openPath(folderPath);
    return true;
  }
  return false;
});

// Actualizaciones: avisa al abrir y cada 6 h; el usuario decide cuándo descargar. Solo baja los bloques que cambiaron.
const actualizador = crearActualizador({
  autoUpdater: electronUpdater.autoUpdater,
  enviar: estado => mainWindow?.webContents.send('actualizacion-estado', estado),
  abrirExterno: url => shell.openExternal(url),
  plataforma: process.platform,
  arch: process.arch,
  versionActual: app.getVersion(),
  empaquetado: app.isPackaged,
  appImage: !!process.env.APPIMAGE
});
ipcMain.handle('update-check', () => actualizador.buscar(true));
ipcMain.handle('update-download', () => actualizador.descargar());
ipcMain.handle('update-install', () => actualizador.instalar());
// Update downloaded and the user closed the app: on Windows the installer opens with its progress bar.
app.on('quit', (_e, exitCode) => { if (exitCode === 0) actualizador.alCerrar(); });
ipcMain.on('app-version', event => { event.returnValue = app.getVersion(); });

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  const appSupportDir = join(appDataDir());
  await iniciarNavegadorVoz(appSupportDir).catch((e) => {
    console.error('Error iniciando navegador integrado de voz:', e);
  });

  createWindow();
  setTimeout(() => actualizador.buscar(false), 8000);
  setInterval(() => actualizador.buscar(false), 6 * 60 * 60 * 1000);

  // Copia real de los datos que aún enlazaban a FOCAL Studio (en segundo plano, una sola vez).
  independizarDeFocal(appSupportDir).catch((e) => console.error('Error independizando de FOCAL Studio:', e));

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
