const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('tiki', {info: () => ipcRenderer.invoke('tiki:info'), quit: () => ipcRenderer.send('tiki:do', 'quit'), restart: () => ipcRenderer.send('tiki:do', 'restart'), full: v => ipcRenderer.send('tiki:do', 'full', v),
  onStart: f => { ipcRenderer.on('tiki:start', (e, s) => f(s)); }, onReady: f => { ipcRenderer.on('tiki:ready', (e, v) => f(v)); }});
