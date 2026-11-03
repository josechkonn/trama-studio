import { app, BrowserWindow, shell } from 'electron';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';
import http from 'node:http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let mainWindow = null;
let serverProcess = null;

const PORT = process.env.PORT || 4949;

function checkServerReady(callback, retries = 30) {
  const req = http.get(`http://localhost:${PORT}/api/state`, (res) => {
    if (res.statusCode === 200) {
      callback();
    } else {
      setTimeout(() => checkServerReady(callback, retries - 1), 200);
    }
  });
  req.on('error', () => {
    if (retries > 0) {
      setTimeout(() => checkServerReady(callback, retries - 1), 200);
    } else {
      console.error('Server timed out, launching window anyway');
      callback();
    }
  });
}

function startBackend() {
  const serverScript = join(__dirname, '..', 'server.mjs');
  serverProcess = spawn(process.execPath, [serverScript], {
    env: { ...process.env, PORT: `${PORT}` },
    stdio: 'inherit'
  });

  serverProcess.on('error', (err) => {
    console.error('Failed to spawn backend:', err);
  });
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

  // Load backend (which serves Vite dist) or dev server
  const startUrl = process.env.VITE_DEV_SERVER_URL || `http://localhost:${PORT}`;

  checkServerReady(() => {
    mainWindow.loadURL(startUrl);
    mainWindow.once('ready-to-show', () => {
      mainWindow.show();
    });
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

app.whenReady().then(() => {
  startBackend();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (serverProcess) serverProcess.kill();
    app.quit();
  }
});

app.on('before-quit', () => {
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch {}
  }
});
