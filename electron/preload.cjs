const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tramaNative', {
  platform: process.platform,
  version: '1.0.0',
  isMac: process.platform === 'darwin',
  selectMedia: (kind) => ipcRenderer.invoke('select-media', kind),
  selectDirectory: (defaultPath) => ipcRenderer.invoke('select-directory', defaultPath),
  openPath: (folderPath) => ipcRenderer.invoke('open-path', folderPath),
  selectApp: (opciones) => ipcRenderer.invoke('select-app', opciones),
  openExternal: (url) => ipcRenderer.invoke('open-external', url)
});
