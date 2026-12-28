const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('radio', {
  connect: (host, port) => ipcRenderer.send('rig', { host, port }),
  onChange: fn => ipcRenderer.on('rig', (_, state) => fn(state)),
});
contextBridge.exposeInMainWorld('sending', { onChange: fn => ipcRenderer.on('tx', (_, state) => fn(state)) });
contextBridge.exposeInMainWorld('ragchew', { ask: (what, ...args) => ipcRenderer.invoke('ask', what, ...args) });
