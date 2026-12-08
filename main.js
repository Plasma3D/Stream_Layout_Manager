// Stream Layout Manager - desktop app.
// Runs the local overlay server inside the app and shows the control panel in its own window.
const { app, BrowserWindow, Menu, shell, globalShortcut, ipcMain, screen } = require('electron');
const path = require('path');

// keep match data + uploaded logos in the user's app-data folder.
// The app was called "SF6 Overlay Studio" before: keep using that folder if it
// is there, so saved players, logos, start.gg and chat logins carry over.
const fs = require('fs');
const legacyData = path.join(app.getPath('appData'), 'SF6 Overlay Studio');
if (fs.existsSync(legacyData)) app.setPath('userData', legacyData);
process.env.SF6_DATA_DIR = app.getPath('userData');
const server = require('./server.js');
const updater = require('./updater.js');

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
    title: 'Stream Layout Manager',
    backgroundColor: '#0b0b12',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b0b12', symbolColor: '#ecebf5', height: 44 },
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  // chat sign-in pages (e.g. the chat column's own "Log in") open in an app window, so the login reaches the chat
  win.webContents.setWindowOpenHandler(({ url }) => { if (isLoginUrl(url)) openLogin(url); else shell.openExternal(url); return { action: 'deny' }; });
  await win.loadURL(`http://localhost:${server.PORT}/control.html`);
  registerHotkeys();
  updater.start(win);
}

// ---------- chat sign-in ----------
// A small app window on the same session as the chat column: after you sign in
// and close it, the chat reloads already logged in. Without "Electron" in the
// user agent (some sign-in pages refuse embedded browsers).
const LOGIN_HOSTS = /(^|\.)(twitch\.tv|google\.com|youtube\.com|kick\.com)$/i;
function isLoginUrl(u) { try { const x = new URL(u); return x.protocol === 'https:' && LOGIN_HOSTS.test(x.hostname); } catch { return false; } }
let loginWin = null;
function openLogin(url) {
  if (loginWin && !loginWin.isDestroyed()) { loginWin.loadURL(url); loginWin.focus(); return; }
  loginWin = new BrowserWindow({ width: 520, height: 780, parent: win, title: 'Sign in to chat', backgroundColor: '#0e0e10', autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.png'), webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'login-preload.js') } });
  loginWin.webContents.setUserAgent(loginWin.webContents.getUserAgent().replace(/\s(Electron|SF6OverlayStudio|sf6-overlay-studio|StreamLayoutManager|stream-layout-manager)\/\S+/gi, ''));
  loginWin.webContents.setWindowOpenHandler(({ url: u }) => { if (isLoginUrl(u)) loginWin.loadURL(u); else shell.openExternal(u); return { action: 'deny' }; });
  loginWin.on('closed', () => { loginWin = null; if (win && !win.isDestroyed()) win.webContents.send('sf6:login-done'); });
  loginWin.loadURL(url);
}
ipcMain.on('sf6:open-login', (e, url) => { if (win && e.sender === win.webContents && isLoginUrl(url)) openLogin(url); });

// stream view on/off: the panel asks for a wider / narrower window (kept on screen)
ipcMain.on('sf6:set-width', (e, w) => {
  if (!win || win.isDestroyed() || e.sender !== win.webContents || win.isMaximized() || win.isFullScreen()) return;
  const b = win.getBounds(), area = screen.getDisplayMatching(b).workArea;
  const width = Math.max(360, Math.min(Math.round(w), area.width));
  if (Math.abs(width - b.width) < 4) return;
  const x = Math.max(area.x, Math.min(b.x, area.x + area.width - width));
  win.setBounds({ x, y: b.y, width, height: b.height }, true);
});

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
  'CommandOrControl+Alt+T': 'transition && window.SF6Actions.transition()',
  'CommandOrControl+Alt+P': 'replay && window.SF6Actions.replay()',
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
