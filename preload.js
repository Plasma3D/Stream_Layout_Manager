// Desktop app only: lets the control panel widen / narrow its own window
// (stream view: OBS preview + chat columns next to the panel).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sf6app', {
  setWidth: w => ipcRenderer.send('sf6:set-width', Number(w) || 0),
  // chat sign-in window; the callback runs when it is closed
  openLogin: url => ipcRenderer.send('sf6:open-login', String(url)),
  onLoginDone: fn => ipcRenderer.on('sf6:login-done', () => fn()),
  // auto-update (updater.js)
  onUpdate: fn => ipcRenderer.on('sf6:update', (e, u) => fn(u)),
  onUpdateProgress: fn => ipcRenderer.on('sf6:update-progress', (e, p) => fn(p)),
  installUpdate: () => ipcRenderer.send('sf6:update-install'),
  openUpdatePage: () => ipcRenderer.send('sf6:update-page'),
});
