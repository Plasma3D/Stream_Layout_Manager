// SF6 Overlay Studio - desktop app.
// Runs the local overlay server inside the app and shows the control panel in its own window.
const { app, BrowserWindow, Menu, shell, globalShortcut } = require('electron');
const path = require('path');

// keep match data + uploaded logos in the user's app-data folder
process.env.SF6_DATA_DIR = app.getPath('userData');
const server = require('./server.js');

let win = null;
if (!app.requestSingleInstanceLock()) app.quit();

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

async function createWindow() {
  await server.start({ quiet: true });
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 480, height: 900, minWidth: 360, minHeight: 560,
    title: 'SF6 Overlay Studio',
    backgroundColor: '#0b0b12',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b0b12', symbolColor: '#ecebf5', height: 44 },
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  await win.loadURL(`http://localhost:${server.PORT}/control.html`);
  registerHotkeys();
}

// Global hotkeys: work even while OBS or the game has focus (also bindable on a Stream Deck)
const HOTKEYS = {
  'CommandOrControl+Alt+1': 'addScore("p1", 1)',
  'CommandOrControl+Alt+2': 'addScore("p2", 1)',
  'CommandOrControl+Alt+Shift+1': 'addScore("p1", -1)',
  'CommandOrControl+Alt+Shift+2': 'addScore("p2", -1)',
  'CommandOrControl+Alt+S': 'swap()',
  'CommandOrControl+Alt+R': 'resetScores()',
  'CommandOrControl+Alt+N': 'nextSet()',
  'CommandOrControl+Alt+H': 'toggle("board.show")',
  'CommandOrControl+Alt+C': 'toggle("cams")',
  'CommandOrControl+Alt+T': 'transition && window.SF6Actions.transition()',
};
// Ctrl+Alt+F1..F8 = OBS scenes in the order of the OBS tab (needs OBS connected)
for (let n = 1; n <= 8; n++) HOTKEYS[`CommandOrControl+Alt+F${n}`] = `scene && window.SF6Actions.scene(${n})`;
function registerHotkeys() {
  for (const [accel, call] of Object.entries(HOTKEYS)) {
    globalShortcut.register(accel, () => {
      if (win && !win.isDestroyed()) win.webContents.executeJavaScript(`window.SF6Actions && window.SF6Actions.${call}`).catch(() => {});
    });
  }
}
app.on('will-quit', () => { globalShortcut.unregisterAll(); server.flush(); });

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
