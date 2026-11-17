import { app, BrowserWindow, shell, ipcMain, dialog } from 'electron';
import os from 'node:os';
import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { iniciarNavegadorVoz, vincularVentanaNavegadorVoz } from './navegador-voz.js';
import { independizarDeFocal } from './independizar.js';

// Asegurar rutas estándar de macOS en PATH (Homebrew Apple Silicon, Homebrew Intel, MacPorts, etc.)
const standardPaths = [
  '/opt/homebrew/bin',
  '/opt/homebrew/sbin',
  '/usr/local/bin',
  '/usr/local/sbin',
  '/opt/local/bin',
  join(os.homedir(), '.local', 'bin'),
  join(os.homedir(), 'bin')
];
const currentPaths = (process.env.PATH || '').split(':');
for (const p of standardPaths) {
  if (!currentPaths.includes(p)) {
    currentPaths.unshift(p);
  }
}
process.env.PATH = currentPaths.filter(Boolean).join(':');

// Los datos de TRAMA pueden vivir en un disco externo (enlazados desde Application Support y la carpeta de
// trabajo elegida en Opciones). Si ese disco no está conectado, se avisa en vez de arrancar sin datos.
{
  const appData = join(os.homedir(), 'Library', 'Application Support');
  const enlaces = [join(appData, 'TRAMA Studio'), join(appData, 'trama-studio')];
  let raizTrabajo = '';
  try { raizTrabajo = JSON.parse(readFileSync(join(os.homedir(), 'Library', 'Preferences', 'com.trama.studio.almacenamiento.json'), 'utf8')).rootPath || ''; } catch {}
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
      webSecurity: false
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

// IPC para abrir cualquier carpeta o archivo en Finder
ipcMain.handle('open-path', async (event, folderPath) => {
  if (folderPath) {
    await shell.openPath(folderPath);
    return true;
  }
  return false;
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  const appSupportDir = join(os.homedir(), 'Library', 'Application Support', 'TRAMA Studio');
  await iniciarNavegadorVoz(appSupportDir).catch((e) => {
    console.error('Error iniciando navegador integrado de voz:', e);
  });

  createWindow();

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
