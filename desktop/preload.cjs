const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('buddyPort', {
  send: (msg) => ipcRenderer.send('buddy', msg),
  listen: (fn) => {
    const listener = (_, msg) => fn(msg);
    ipcRenderer.on('cue', listener);
    return () => ipcRenderer.removeListener('cue', listener);
  }
});
