// Test helpers: start the real app (Electron) on its own empty data folder and port, drive it over the
// Chrome DevTools protocol, stop only what the suite started.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(__dirname, 'out');
const ELECTRON = path.join(ROOT, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const wait = ms => new Promise(r => setTimeout(r, ms));

function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(pid), '/t', '/f'], { stdio: 'ignore' });
    else process.kill(-pid, 'SIGKILL');
  } catch { }
}

// one page (panel, overlay, chat frame…) over CDP
async function attach(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('CDP connect failed')); });
  let id = 0; const pend = new Map(); const errs = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errs.push((d.exception && d.exception.description) || d.text); }
    if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  };
  const cmd = (method, params) => new Promise(r => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await cmd('Runtime.enable');
  // run JS in the page; a thrown error comes back as an Error here
  const ev = async js => {
    const m = await cmd('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
    const x = m.result && m.result.exceptionDetails;
    if (x) throw new Error('in page: ' + ((x.exception && x.exception.description) || x.text).split('\n')[0]);
    return m.result && m.result.result ? m.result.result.value : undefined;
  };
  // poll until the expression is truthy; returns its value (or the last one on time out)
  const waitFor = async (js, ms = 8000, every = 200) => {
    const end = Date.now() + ms; let v;
    while (Date.now() < end) { try { v = await ev(js); } catch { v = undefined; } if (v) return v; await wait(every); }
    return v;
  };
  const shot = async name => {
    const m = await cmd('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name), Buffer.from(m.result.data, 'base64'));
  };
  const setFile = async (sel, file) => {
    await cmd('DOM.enable');
    const d = await cmd('DOM.getDocument', { depth: -1 });
    const q = await cmd('DOM.querySelector', { nodeId: d.result.root.nodeId, selector: sel });
    return cmd('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [file] });
  };
  const close = () => { try { ws.close(); } catch { } };
  return { ev, waitFor, shot, setFile, cmd, errs, close };
}

// the app on its own data folder; seed(dir) can put files there before it starts
async function startApp({ data, port, dbg, seed }) {
  fs.rmSync(data, { recursive: true, force: true }); fs.mkdirSync(data, { recursive: true });
  if (seed) seed(data);
  const proc = spawn(ELECTRON, ['.', '--remote-debugging-port=' + dbg], {
    cwd: ROOT, stdio: 'ignore', env: { ...process.env, SLM_USER_DATA: data, PORT: String(port), SLM_TEST_DOWNLOADS: data, ELECTRON_ENABLE_LOGGING: '' },
  });
  const app = {
    proc, port, dbg, data, base: `http://localhost:${port}/`,
    targets: async () => { try { return await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); } catch { return []; } },
    async find(re, type = 'page', ms = 20000) {
      const end = Date.now() + ms;
      while (Date.now() < end) { const t = (await app.targets()).find(x => x.type === type && re.test(x.url)); if (t) return t; await wait(400); }
      throw new Error('window not found: ' + re);
    },
    async panel() {
      const P = await attach(await app.find(/control\.html/));
      // the app's own "Are you sure?" boxes answer Yes by themselves: nothing pops up while the tests run
      const quiet = 'window.confirm = () => true; window.alert = () => {}; window.prompt = (q, d) => d || "";';
      await P.cmd('Page.enable'); await P.cmd('Page.addScriptToEvaluateOnNewDocument', { source: quiet });
      await P.ev(quiet + ' 1');
      await P.waitFor('window.Sync && Sync.state && window.SF6Actions && 1', 15000);
      return P;
    },
    kill() { killTree(proc.pid); },
  };
  return app;
}

// an overlay screen inside the panel page (same origin: its errors land in the panel's error list)
const overlayFrame = (P, scene, id = 'tf') => P.ev(`(() => {
  document.querySelectorAll('#${id}').forEach(f => f.remove());
  const f = document.createElement('iframe'); f.id = '${id}';
  f.style.cssText = 'position:fixed;left:0;top:0;width:1920px;height:1080px;transform:scale(.25);transform-origin:0 0;z-index:99999;border:0;pointer-events:none;background:#000';
  f.src = 'overlay.html${scene ? '?scene=' + scene : ''}'; document.body.append(f);
  return new Promise(r => f.onload = () => r(1)); })()`).then(() => P.waitFor(`(() => { const d = document.querySelector('#${id}').contentDocument; return d && d.readyState === 'complete' && d.querySelector('#stage') && /scene-/.test(d.body.className); })()`, 10000));
const inOverlay = (P, js, id = 'tf') => P.ev(`(() => { const d = document.querySelector('#${id}').contentDocument; return ${js}; })()`);

module.exports = { ROOT, OUT, wait, killTree, attach, startApp, overlayFrame, inOverlay };
