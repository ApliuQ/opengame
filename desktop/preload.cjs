const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', { quit: () => ipcRenderer.send('quit'), gpuInfo: () => ipcRenderer.invoke('gpu-info'), platform: process.platform });
