const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('radio', {
  connect: (host, port) => ipcRenderer.send('rig', { host, port }),
  onChange: fn => ipcRenderer.on('rig', (_, state) => fn(state)),
});
contextBridge.exposeInMainWorld('chatHistory', { ask: (what, ...args) => ipcRenderer.invoke('history', what, ...args) });
