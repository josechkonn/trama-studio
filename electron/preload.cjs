const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('tramaNative', {
  platform: process.platform,
  version: ipcRenderer.sendSync('app-version'),
  isMac: process.platform === 'darwin',
  getPathForFile: (file) => {
    try { return webUtils.getPathForFile(file) || ''; } catch { return ''; }
  },
  selectMedia: (kind) => ipcRenderer.invoke('select-media', kind),
  selectDirectory: (defaultPath) => ipcRenderer.invoke('select-directory', defaultPath),
  openPath: (folderPath) => ipcRenderer.invoke('open-path', folderPath),
  selectApp: (opciones) => ipcRenderer.invoke('select-app', opciones),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  downloadUpdate: () => ipcRenderer.invoke('update-download'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdateState: (cb) => {
    const h = (_e, estado) => cb(estado);
    ipcRenderer.on('actualizacion-estado', h);
    return () => ipcRenderer.removeListener('actualizacion-estado', h);
  }
});
