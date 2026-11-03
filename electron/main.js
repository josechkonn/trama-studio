import { app, BrowserWindow, shell } from 'electron';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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
  console.log('FOCAL backend initialized inside Electron main process.');
} catch (err) {
  console.error('Error importing server.mjs:', err);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#07090E',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    vibrancy: 'under-window',
    visualEffectState: 'active',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false
    },
    show: false
  });

  const startUrl = process.env.VITE_DEV_SERVER_URL || `http://localhost:${PORT}`;

  mainWindow.loadURL(startUrl).catch((err) => {
    console.error('Initial loadURL failed, retrying in 500ms...', err);
    setTimeout(() => {
      mainWindow?.loadURL(startUrl);
    }, 500);
  });

  mainWindow.webContents.on('did-fail-load', () => {
    setTimeout(() => {
      mainWindow?.loadURL(startUrl);
    }, 500);
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  createWindow();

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
