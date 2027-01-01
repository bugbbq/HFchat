const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('radio', {
  connect: (host, port) => ipcRenderer.send('rig', { host, port }),
  // HFchat runs rigctld itself, for the radio picked in Setup.
  run: radio => ipcRenderer.send('rig', { radio }),
  onChange: fn => ipcRenderer.on('rig', (_, state) => fn(state)),
  onMeters: fn => ipcRenderer.on('meters', (_, m) => fn(m)),
});
contextBridge.exposeInMainWorld('sending', { onChange: fn => ipcRenderer.on('tx', (_, state) => fn(state)) });
contextBridge.exposeInMainWorld('hfchat', { ask: (what, ...args) => ipcRenderer.invoke('ask', what, ...args) });
