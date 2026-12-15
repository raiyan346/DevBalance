const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('buddyPort', {
  send: (msg) => ipcRenderer.send('buddy', msg),
  listen: (fn) => {
    const listener = (_, msg) => fn(msg);
    ipcRenderer.on('cue', listener);
    return () => ipcRenderer.removeListener('cue', listener);
  }
});
let interactive = false;
function hit(next) {
  if (interactive !== next) {
    interactive = next;
    ipcRenderer.send('hit', next);
  }
}
window.addEventListener('mousemove', (event) => hit(!!event.target.closest?.('.buddy-speech')));
window.addEventListener('DOMContentLoaded', () =>
  new MutationObserver(() => {
    if (!document.querySelector('.buddy-speech')) hit(false);
  }).observe(document.body, { childList: true, subtree: true })
);
