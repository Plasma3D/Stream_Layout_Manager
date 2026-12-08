// Auto-update from GitHub Releases (desktop app only).
// - Checks the latest release when the app starts and every 6 hours.
// - Installed with the installer: "Update now" downloads the new Setup exe, runs it
//   (it closes this app, installs over it and opens the new version), then quits.
// - Running from the zip: "Download" opens the release page instead.
const { app, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const REPO = 'Plasma3D/Stream_Layout_Manager';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const EVERY = 6 * 60 * 60 * 1000;
// SLM_UPDATE_API: point the check at a test server
const api = () => process.env.SLM_UPDATE_API || API;

const parse = v => String(v || '').replace(/^v/i, '').split(/[.-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
function newer(a, b) { // is version a newer than b?
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
// installed by the installer = its uninstaller sits next to the exe
const exeDir = () => path.dirname(process.execPath);
const installed = () => fs.existsSync(path.join(exeDir(), 'unins000.exe'));

let win = null, latest = null, busy = false, timer = null;
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };

// returns { status: 'latest' | 'available' | 'error', version }
async function check() {
  try {
    const r = await fetch(api(), { headers: { 'User-Agent': 'StreamLayoutManager-updater', Accept: 'application/vnd.github+json' } });
    if (!r.ok) return { status: 'error', error: 'GitHub answered ' + r.status };
    const rel = await r.json();
    const version = String(rel.tag_name || '').replace(/^v/i, '');
    if (!version || rel.draft || rel.prerelease || !newer(version, app.getVersion())) return { status: 'latest', version: app.getVersion() };
    const setup = (rel.assets || []).find(a => /setup.*\.exe$/i.test(a.name));
    latest = { version, page: rel.html_url, setupUrl: setup && setup.browser_download_url, setupName: setup && setup.name, size: setup && setup.size };
    send('sf6:update', { version, current: app.getVersion(), canInstall: installed() && !!latest.setupUrl });
    return { status: 'available', version };
  } catch { return { status: 'error', error: 'no internet connection' }; } // offline: try again later
}

async function download(url, file, total) {
  const r = await fetch(url, { headers: { 'User-Agent': 'StreamLayoutManager-updater' } });
  if (!r.ok || !r.body) throw new Error('Download failed (' + r.status + ')');
  const size = Number(r.headers.get('content-length')) || total || 0;
  const out = fs.createWriteStream(file);
  let got = 0, lastPct = -1;
  const reader = r.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
      const pct = size ? Math.floor(got * 100 / size) : 0;
      if (pct !== lastPct) { lastPct = pct; send('sf6:update-progress', { pct, got, size }); }
    }
  } finally { await new Promise(res => out.end(res)); }
  if (size && got !== size) throw new Error('Download was cut off');
}

async function install() {
  if (busy || !latest) return;
  if (!installed() || !latest.setupUrl) { shell.openExternal(latest.page); return; }
  busy = true;
  try {
    const file = path.join(os.tmpdir(), latest.setupName || 'Stream-Layout-Manager-Setup.exe');
    await download(latest.setupUrl, file, latest.size);
    send('sf6:update-progress', { pct: 100, done: true });
    // same place as now: for everyone (Program Files) or just this user
    const allUsers = !exeDir().toLowerCase().startsWith(app.getPath('home').toLowerCase());
    const args = ['/SILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CLOSEAPPLICATIONS', '/RELAUNCH', allUsers ? '/ALLUSERS' : '/CURRENTUSER'];
    const child = spawn(file, args, { detached: true, stdio: 'ignore' });
    // installer running: quit so it can replace the files (saved data is written on quit)
    child.once('spawn', () => { child.unref(); setTimeout(() => app.quit(), 800); });
    child.once('error', e => { busy = false; send('sf6:update-progress', { error: 'could not start the installer (' + e.code + ')' }); });
  } catch (e) {
    busy = false;
    send('sf6:update-progress', { error: e.syscall === 'spawn' ? 'could not start the installer' : (e.message || 'something went wrong') });
  }
}

// only the built app checks by itself (not `npm start`)
const canAuto = () => app.isPackaged || !!process.env.SLM_UPDATE_API;
function setAuto(on) {
  clearInterval(timer); timer = null;
  if (on && canAuto()) timer = setInterval(check, EVERY);
}
function start(mainWin, auto = true) {
  win = mainWin;
  ipcMain.on('sf6:update-install', e => { if (e.sender === win.webContents) install(); });
  ipcMain.on('sf6:update-page', e => { if (e.sender === win.webContents && latest) shell.openExternal(latest.page); });
  setAuto(auto);
  if (auto && canAuto()) setTimeout(check, 4000);
}
// Settings → Check now (works from source too)
const checkNow = () => check();

module.exports = { start, setAuto, checkNow, newer };
