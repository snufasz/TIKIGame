const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('tiki', {info: () => ipcRenderer.invoke('tiki:info'), quit: () => ipcRenderer.send('tiki:do', 'quit'), restart: () => ipcRenderer.send('tiki:do', 'restart'), full: v => ipcRenderer.send('tiki:do', 'full', v), size: (w, h) => ipcRenderer.send('tiki:do', 'size', [w, h]), graphics: v => ipcRenderer.send('tiki:do', 'graphics', v), drawn: q => ipcRenderer.send('tiki:do', 'drawn', q), presence: q => ipcRenderer.send('tiki:do', 'presence', q),
  onStart: f => { ipcRenderer.on('tiki:start', (e, s) => f(s)); }, onReady: f => { ipcRenderer.on('tiki:ready', (e, v) => f(v)); },
  // the server program: files, and people who come by address (each looks like a WebSocket to the page)
  load: n => ipcRenderer.invoke('tiki:load', n), save: (n, t) => ipcRenderer.invoke('tiki:save', n, t), unlisten: () => ipcRenderer.send('tiki:unlisten'), onStop: f => { ipcRenderer.on('tiki:stop', () => f()); }, onDoor: f => { door = f; },
  listen: (port, router, open) => { came = open; return ipcRenderer.invoke('tiki:listen', port, router); }});
let came = null, door = null; const socks = new Map(); ipcRenderer.on('tiki:sock', (e, id, what, d) => {
  if (what === 'door') { if (door) door(d); return; }
  if (what === 'open') { const s = {msg: null, end: null}; socks.set(id, s); if (came) came({send: q => ipcRenderer.send('tiki:send', id, q), close: () => ipcRenderer.send('tiki:drop', id), listen: (m, c) => { s.msg = m; s.end = c; }}); } else { const s = socks.get(id); if (!s) return; if (what === 'msg') { if (s.msg) s.msg(d); } else { socks.delete(id); if (s.end) s.end(); } }
});
