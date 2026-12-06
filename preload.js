// Desktop app only: lets the control panel widen / narrow its own window
// (stream view: OBS preview + chat columns next to the panel).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sf6app', {
  setWidth: w => ipcRenderer.send('sf6:set-width', Number(w) || 0),
});
