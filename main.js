// Stream Layout Manager - desktop app.
// Runs the local overlay server inside the app and shows the control panel in its own window.
const { app, BrowserWindow, Menu, shell, globalShortcut, ipcMain, screen, dialog, webFrameMain } = require('electron');
const CHAT_PICK = require('./chat-pick.js');
const path = require('path');

// keep match data + uploaded logos in the user's app-data folder.
// The app was called "SF6 Overlay Studio" before: keep using that folder if it
// is there, so saved players, logos, start.gg and chat logins carry over.
const fs = require('fs');
const legacyData = path.join(app.getPath('appData'), 'SF6 Overlay Studio');
if (fs.existsSync(legacyData)) app.setPath('userData', legacyData);
if (process.env.SLM_USER_DATA) app.setPath('userData', process.env.SLM_USER_DATA); // tests: a separate data folder
process.env.SF6_DATA_DIR = app.getPath('userData');

const Hotkeys = require('./hotkeys.js');

// ---------- app settings (app-settings.json in the data folder) ----------
// Settings tab: updates, window, shortcuts, layout presets. Also remembers the window's last size and place.
const SET_FILE = path.join(app.getPath('userData'), 'app-settings.json');
const SET_DEFAULTS = { autoUpdate: true, alwaysOnTop: false, zoom: 1, hotkeys: null, presets: [], startPreset: '', lastBounds: null, lastMax: false };
let settings = { ...SET_DEFAULTS };
try { settings = { ...SET_DEFAULTS, ...JSON.parse(fs.readFileSync(SET_FILE, 'utf8')) }; } catch { }
if (!Array.isArray(settings.presets)) settings.presets = [];
let saveT;
function saveSettings(now) {
  clearTimeout(saveT);
  const write = () => { try { fs.writeFileSync(SET_FILE, JSON.stringify(settings, null, 2)); } catch { } };
  if (now) write(); else saveT = setTimeout(write, 300);
}
const ZOOMS = [0.8, 0.9, 1, 1.1, 1.25];
const clampZoom = z => ZOOMS.includes(Number(z)) ? Number(z) : 1;
// a saved size/place is only used when it is still (mostly) on a connected screen
function onScreen(b) {
  return !!b && b.width >= 300 && b.height >= 300 && screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x < a.x + a.width - 60 && b.x + b.width > a.x + 60 && b.y >= a.y - 20 && b.y < a.y + a.height - 60;
  });
}
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : undefined);
function cleanView(v) {
  v = v && typeof v === 'object' ? v : {};
  return { preview: !!v.preview, chat: !!v.chat, panelW: num(v.panelW), chatW: num(v.chatW), tab: String(v.tab || 'match').slice(0, 20) };
}
function cleanHotkeys(h) {
  const out = { app: {}, global: {} };
  for (const kind of ['app', 'global']) for (const a of Hotkeys.ACTIONS) {
    const k = h && h[kind] && h[kind][a.id];
    out[kind][a.id] = typeof k === 'string' ? k.slice(0, 60) : a[kind];
  }
  return out;
}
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
  // open like last time, or with the layout preset picked in Settings
  const start = settings.presets.find(p => p.name === settings.startPreset);
  if (start) settings.zoom = clampZoom(start.zoom);
  const bounds = start ? start.bounds : settings.lastBounds;
  const restored = onScreen(bounds);
  win = new BrowserWindow({
    ...(restored ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } : { width: 480, height: 900 }),
    minWidth: 360, minHeight: 560,
    title: 'Stream Layout Manager',
    backgroundColor: '#0b0b12',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b0b12', symbolColor: '#ecebf5', height: 44 },
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  // chat sign-in pages (e.g. the chat column's own "Log in") open in an app window, so the login reaches the chat
  win.webContents.setWindowOpenHandler(({ url }) => { if (isEditorUrl(url)) openEditor(url); else if (isLoginUrl(url)) openLogin(url); else shell.openExternal(url); return { action: 'deny' }; });
  if (start ? start.maximized : restored && settings.lastMax) win.maximize();
  win.setAlwaysOnTop(!!settings.alwaysOnTop);
  win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(settings.zoom));
  // chat column (Twitch / YouTube / Kick frame): Alt+click a message → the panel shows it on stream (chat-pick.js)
  win.webContents.on('did-frame-finish-load', (e, isMain, pid, rid) => {
    if (isMain) return;
    const f = webFrameMain.fromId(pid, rid); if (!f) return;
    let host = ''; try { host = new URL(f.url).hostname; } catch { }
    if (/(^|\.)(twitch\.tv|youtube\.com|kick\.com)$/.test(host)) f.executeJavaScript(CHAT_PICK).catch(() => { });
  });
  win.on('close', () => { settings.lastMax = win.isMaximized(); settings.lastBounds = win.getNormalBounds(); saveSettings(true); });
  startView = start ? start.view : null;
  // ?restored: the window already has its saved size, so the stream view must not resize it
  await win.loadURL(`http://localhost:${server.PORT}/control.html${restored ? '?restored=1' : ''}`);
  registerHotkeys();
  updater.start(win, settings.autoUpdate);
}
let startView = null;

// ---------- Settings tab (IPC) ----------
const own = e => win && !win.isDestroyed() && e.sender === win.webContents;
function publicSettings() {
  return {
    version: app.getVersion(), packaged: app.isPackaged,
    autoUpdate: settings.autoUpdate, alwaysOnTop: settings.alwaysOnTop, zoom: settings.zoom,
    openAtLogin: app.isPackaged ? app.getLoginItemSettings().openAtLogin : false,
    hotkeys: Hotkeys.merge(settings.hotkeys), hotkeysFailed: hkFailed,
    presets: settings.presets.map(p => ({ name: p.name, width: p.bounds.width, height: p.bounds.height, maximized: p.maximized, zoom: p.zoom, view: p.view })),
    startPreset: settings.startPreset,
  };
}
ipcMain.handle('sf6:settings-get', e => (own(e) ? publicSettings() : null));
ipcMain.handle('sf6:settings-set', (e, patch) => {
  if (!own(e) || !patch || typeof patch !== 'object') return null;
  if ('autoUpdate' in patch) { settings.autoUpdate = !!patch.autoUpdate; updater.setAuto(settings.autoUpdate); }
  if ('alwaysOnTop' in patch) { settings.alwaysOnTop = !!patch.alwaysOnTop; win.setAlwaysOnTop(settings.alwaysOnTop); }
  if ('openAtLogin' in patch && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!patch.openAtLogin });
  if ('zoom' in patch) { settings.zoom = clampZoom(patch.zoom); win.webContents.setZoomFactor(settings.zoom); }
  if ('hotkeys' in patch) { settings.hotkeys = cleanHotkeys(patch.hotkeys); registerHotkeys(); }
  if ('startPreset' in patch) settings.startPreset = settings.presets.some(p => p.name === patch.startPreset) ? patch.startPreset : '';
  saveSettings();
  return publicSettings();
});
// while a shortcut is being recorded in Settings, the global ones must not fire
ipcMain.on('sf6:hotkeys-pause', (e, on) => { if (own(e)) { hkPaused = !!on; registerHotkeys(); } });
ipcMain.handle('sf6:preset-save', (e, data) => {
  if (!own(e)) return null;
  const name = String((data && data.name) || '').trim().slice(0, 40);
  if (!name) return null;
  const p = { name, bounds: win.getNormalBounds(), maximized: win.isMaximized(), zoom: settings.zoom, view: cleanView(data.view) };
  const i = settings.presets.findIndex(x => x.name === name);
  if (i >= 0) settings.presets[i] = p; else settings.presets.push(p);
  saveSettings();
  return publicSettings();
});
ipcMain.handle('sf6:preset-apply', (e, name) => {
  const p = own(e) && settings.presets.find(x => x.name === name);
  if (!p) return null;
  if (win.isMaximized()) win.unmaximize();
  if (onScreen(p.bounds)) win.setBounds(p.bounds, true);
  if (p.maximized) win.maximize();
  settings.zoom = clampZoom(p.zoom); win.webContents.setZoomFactor(settings.zoom);
  saveSettings();
  return { view: p.view, settings: publicSettings() };
});
ipcMain.handle('sf6:preset-delete', (e, name) => {
  if (!own(e)) return null;
  settings.presets = settings.presets.filter(x => x.name !== name);
  if (settings.startPreset === name) settings.startPreset = '';
  saveSettings();
  return publicSettings();
});
// settings backup (Settings tab → Export / Import): the app's own settings, without this PC's window place
ipcMain.handle('sf6:backup-get', e => {
  if (!own(e)) return null;
  return { autoUpdate: settings.autoUpdate, alwaysOnTop: settings.alwaysOnTop, zoom: settings.zoom, hotkeys: Hotkeys.merge(settings.hotkeys),
    presets: settings.presets, startPreset: settings.startPreset, openAtLogin: app.isPackaged ? app.getLoginItemSettings().openAtLogin : false };
});
ipcMain.handle('sf6:backup-set', (e, b) => {
  if (!own(e) || !b || typeof b !== 'object') return null;
  settings.autoUpdate = b.autoUpdate !== false; updater.setAuto(settings.autoUpdate);
  settings.alwaysOnTop = !!b.alwaysOnTop; win.setAlwaysOnTop(settings.alwaysOnTop);
  settings.zoom = clampZoom(b.zoom); win.webContents.setZoomFactor(settings.zoom);
  if (b.hotkeys) { settings.hotkeys = cleanHotkeys(b.hotkeys); registerHotkeys(); }
  if (Array.isArray(b.presets)) settings.presets = b.presets.filter(p => p && typeof p.name === 'string' && p.bounds && typeof p.bounds === 'object')
    .slice(0, 30).map(p => ({ name: p.name.slice(0, 40), bounds: { x: Math.round(Number(p.bounds.x)) || 0, y: Math.round(Number(p.bounds.y)) || 0, width: num(p.bounds.width) || 1200, height: num(p.bounds.height) || 800 },
      maximized: !!p.maximized, zoom: clampZoom(p.zoom), view: cleanView(p.view) }));
  settings.startPreset = settings.presets.some(p => p.name === b.startPreset) ? b.startPreset : '';
  if ('openAtLogin' in b && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!b.openAtLogin });
  saveSettings(true);
  return publicSettings();
});
// the panel asks once after it loads: the start-up preset's columns and tab
ipcMain.handle('sf6:startup-view', e => { if (!own(e)) return null; const v = startView; startView = null; return v; });
ipcMain.handle('sf6:update-check', e => (own(e) ? updater.checkNow() : null));

// ---------- chat sign-in ----------
// A small app window on the same session as the chat column: after you sign in
// and close it, the chat reloads already logged in. Without "Electron" in the
// user agent (some sign-in pages refuse embedded browsers).
const LOGIN_HOSTS = /(^|\.)(twitch\.tv|google\.com|youtube\.com|kick\.com)$/i;
function isLoginUrl(u) { try { const x = new URL(u); return x.protocol === 'https:' && LOGIN_HOSTS.test(x.hostname); } catch { return false; } }
let loginWin = null;

// layout editor (Style → Custom → Layout editor…): its own big window
const isEditorUrl = u => { try { const x = new URL(u); return x.origin === `http://localhost:${server.PORT}` && x.pathname === '/editor.html'; } catch { return false; } };
let editorWin = null;
function openEditor(url) {
  if (editorWin && !editorWin.isDestroyed()) { if (editorWin.isMinimized()) editorWin.restore(); editorWin.focus(); return; }
  const area = screen.getPrimaryDisplay().workArea;
  editorWin = new BrowserWindow({ width: Math.min(1600, area.width), height: Math.min(940, area.height), title: 'Layout editor', backgroundColor: '#0b0b12', autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.png'), webPreferences: { contextIsolation: true, sandbox: true } });
  editorWin.webContents.setWindowOpenHandler(({ url: u }) => { shell.openExternal(u); return { action: 'deny' }; });
  editorWin.on('closed', () => { editorWin = null; });
  // the editor has unsaved changes (its beforeunload): ask before closing
  editorWin.webContents.on('will-prevent-unload', e => {
    const c = dialog.showMessageBoxSync(editorWin, { type: 'question', buttons: ['Close without saving', 'Keep editing'], defaultId: 1, cancelId: 1, title: 'Unsaved changes', message: 'This layout has unsaved changes.', detail: 'Close the editor and lose them? (Keep editing, then press Save.)' });
    if (c === 0) e.preventDefault();
  });
  editorWin.loadURL(url);
}
function openLogin(url) {
  if (loginWin && !loginWin.isDestroyed()) { loginWin.loadURL(url); loginWin.focus(); return; }
  loginWin = new BrowserWindow({ width: 520, height: 780, parent: win, title: 'Sign in to chat', backgroundColor: '#0e0e10', autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.png'), webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'login-preload.js') } });
  loginWin.webContents.setUserAgent(loginWin.webContents.getUserAgent().replace(/\s(Electron|SF6OverlayStudio|sf6-overlay-studio|StreamLayoutManager|stream-layout-manager)\/\S+/gi, ''));
  loginWin.webContents.setWindowOpenHandler(({ url: u }) => { if (isLoginUrl(u)) loginWin.loadURL(u); else shell.openExternal(u); return { action: 'deny' }; });
  loginWin.on('closed', () => { loginWin = null; if (win && !win.isDestroyed()) win.webContents.send('sf6:login-done'); });
  loginWin.loadURL(url);
}
// Twitch sign-in (Settings → Twitch markers): Twitch sends the browser back to the redirect URL with the token
ipcMain.handle('sf6:twitch-auth', (e, clientId) => new Promise(resolve => {
  if (!win || e.sender !== win.webContents || !/^[a-z0-9]{20,40}$/i.test(String(clientId))) return resolve({ error: 'Not allowed' });
  const redirect = `http://localhost:${server.PORT}/twitch-auth`, stateKey = require('crypto').randomBytes(12).toString('hex');
  const auth = 'https://id.twitch.tv/oauth2/authorize?' + new URLSearchParams({ response_type: 'token', client_id: clientId, redirect_uri: redirect, scope: 'channel:manage:broadcast', state: stateKey, force_verify: 'true' });
  const w = new BrowserWindow({ parent: win, width: 520, height: 760, title: 'Connect Twitch', autoHideMenuBar: true, backgroundColor: '#0e0e10',
    icon: path.join(__dirname, 'assets', 'icon.png'), webPreferences: { contextIsolation: true, sandbox: true, partition: 'twitch-auth' } });
  let done = false;
  const finish = r => { if (done) return; done = true; resolve(r); if (!w.isDestroyed()) w.close(); };
  const check = (ev, url) => {
    if (!String(url).startsWith(redirect)) return;
    if (ev && ev.preventDefault) ev.preventDefault();
    const q = new URLSearchParams(String(url).split('#')[1] || String(url).split('?')[1] || '');
    if (q.get('state') !== stateKey) return finish({ error: 'Twitch sign-in did not match' });
    if (q.get('access_token')) return finish({ token: q.get('access_token') });
    finish({ error: q.get('error_description') || 'Twitch sign-in was cancelled' });
  };
  w.webContents.on('will-redirect', check); w.webContents.on('will-navigate', check);
  w.webContents.on('did-redirect-navigation', check); w.webContents.on('did-navigate', check);
  w.webContents.setWindowOpenHandler(({ url: u }) => { shell.openExternal(u); return { action: 'deny' }; });
  w.on('closed', () => finish({ error: 'Twitch sign-in was closed' }));
  w.loadURL(auth);
}));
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

// Global hotkeys: work even while OBS or the game has focus (also bindable on a Stream Deck).
// Keys come from Settings → Shortcuts (hotkeys.js has the defaults); each runs SF6Actions.run(id) in the panel.
let hkPaused = false, hkFailed = [];
function registerHotkeys() {
  globalShortcut.unregisterAll();
  hkFailed = [];
  if (hkPaused) return;
  for (const [id, accel] of Object.entries(Hotkeys.merge(settings.hotkeys).global)) {
    if (!accel) continue;
    let ok = false;
    try {
      ok = globalShortcut.register(accel, () => {
        if (win && !win.isDestroyed()) win.webContents.executeJavaScript(`window.SF6Actions && window.SF6Actions.run && window.SF6Actions.run(${JSON.stringify(id)})`).catch(() => {});
      });
    } catch { ok = false; }
    if (!ok) hkFailed.push(id); // taken by another app, or not a valid key
  }
}
app.on('will-quit', () => { globalShortcut.unregisterAll(); server.flush(); saveSettings(true); });

// test runs (tools/test): downloads go straight to a temp folder, no Save dialog
if (process.env.SLM_TEST_DOWNLOADS) app.whenReady().then(() => require('electron').session.defaultSession.on('will-download', (e, item) => item.setSavePath(require('path').join(process.env.SLM_TEST_DOWNLOADS, item.getFilename()))));
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
