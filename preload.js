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
  checkUpdate: () => ipcRenderer.invoke('sf6:update-check'),
  // Settings tab (main.js keeps app-settings.json)
  getSettings: () => ipcRenderer.invoke('sf6:settings-get'),
  setSettings: patch => ipcRenderer.invoke('sf6:settings-set', patch),
  pauseHotkeys: on => ipcRenderer.send('sf6:hotkeys-pause', !!on),
  savePreset: (name, view) => ipcRenderer.invoke('sf6:preset-save', { name, view }),
  applyPreset: name => ipcRenderer.invoke('sf6:preset-apply', name),
  deletePreset: name => ipcRenderer.invoke('sf6:preset-delete', name),
  startupView: () => ipcRenderer.invoke('sf6:startup-view'),
  // settings backup
  backupGet: () => ipcRenderer.invoke('sf6:backup-get'),
  backupSet: b => ipcRenderer.invoke('sf6:backup-set', b),
  // Twitch markers: sign in, returns { token } or { error }
  twitchAuth: clientId => ipcRenderer.invoke('sf6:twitch-auth', String(clientId)),
});
