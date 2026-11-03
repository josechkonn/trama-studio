const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('focalNative', {
  platform: process.platform,
  version: '1.0.0',
  isMac: process.platform === 'darwin'
});
