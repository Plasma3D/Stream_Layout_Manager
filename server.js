// SF6 Stream Overlay - local server (no dependencies, Node 18+)
// Serves the overlay files and keeps every OBS source / control panel in sync.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT) || 3005;
const ROOT = __dirname; // app files (may be inside the desktop app's archive, read-only)
const DATA_DIR = process.env.SF6_DATA_DIR || __dirname; // where state + uploads are saved
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.webm': 'video/webm', '.mp4': 'video/mp4',
};
const startgg = require('./startgg.js')(DATA_DIR);
const challonge = require('./challonge.js')(DATA_DIR, startgg.summary);
const twitch = require('./twitch.js')(DATA_DIR);

// set history: one entry per finished set (Next set), newest last
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
let history = [];
try { history = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')); } catch { }
if (!Array.isArray(history)) history = [];
function saveHistory() { try { fs.writeFileSync(HISTORY_FILE, JSON.stringify(history)); } catch { } }
// custom layouts (layout editor): saved as one list, the one on stream is copied into the state
const LAYOUTS_FILE = path.join(DATA_DIR, 'layouts.json');
let layouts = [];
try { layouts = JSON.parse(fs.readFileSync(LAYOUTS_FILE, 'utf8')); } catch { }
if (!Array.isArray(layouts)) layouts = [];
// clips filed this run (replays / highlights): the only files /api/clip/file serves
const clipFiles = new Set();
// event presets: a saved event setup (name, logo, colors, layout, commentators…), one click to switch
const PRESETS_FILE = path.join(DATA_DIR, 'presets.json');
let presets = [];
try { presets = JSON.parse(fs.readFileSync(PRESETS_FILE, 'utf8')); if (!Array.isArray(presets)) presets = []; } catch { }
function savePresets() {
  try { fs.writeFileSync(PRESETS_FILE + '.tmp', JSON.stringify(presets)); fs.renameSync(PRESETS_FILE + '.tmp', PRESETS_FILE); } catch { }
}
function cleanPreset(p) {
  if (!isObj(p) || !isObj(p.data)) return null;
  const id = String(p.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40), name = String(p.name || '').trim().slice(0, 60);
  if (!id || !name) return null;
  return { id, name, saved: Number(p.saved) || Date.now(), data: p.data };
}
function saveLayouts() {
  try { fs.writeFileSync(LAYOUTS_FILE + '.tmp', JSON.stringify(layouts)); fs.renameSync(LAYOUTS_FILE + '.tmp', LAYOUTS_FILE); } catch { }
}
function cleanLayout(L) {
  if (!isObj(L) || !Array.isArray(L.blocks) || L.blocks.length > 300) return null;
  const id = String(L.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (!id) return null;
  return { ...L, id, name: String(L.name || 'Layout').slice(0, 60), blocks: L.blocks.filter(isObj), updated: Date.now() };
}
function cleanSet(b) {
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const pl = p => ({ name: str(p && p.name, 60), team: str(p && p.team, 60), char: str(p && p.char, 40), score: Math.max(0, Math.min(99, Math.round(Number(p && p.score) || 0))) });
  return { t: Date.now(), event: str(b.event, 80), round: str(b.round, 60), bestOf: Math.max(0, Math.min(99, Math.round(Number(b.bestOf) || 0))), game: str(b.game, 30), p1: pl(b.p1), p2: pl(b.p2) };
}
// fonts for custom layouts (layout editor → Fonts); checked by their first bytes too
const FONT_EXT = { 'font/ttf': '.ttf', 'font/otf': '.otf', 'font/woff': '.woff', 'font/woff2': '.woff2' };
const FONT_MAGIC = { '.ttf': ['00010000', '74727565'], '.otf': ['4f54544f', '00010000'], '.woff': ['774f4646'], '.woff2': ['774f4632'] };
// looping video backgrounds for custom layouts
const VIDEO_EXT = { 'video/webm': '.webm', 'video/mp4': '.mp4' };
const IMG_EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg' };

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(a, b) {
  const out = { ...(isObj(a) ? a : {}) };
  for (const k of Object.keys(isObj(b) ? b : {})) {
    if ((b[k] === null || b[k] === undefined) && isObj(out[k])) continue; // ignore broken values
    out[k] = isObj(b[k]) && isObj(out[k]) ? merge(out[k], b[k]) : b[k];
  }
  return out;
}

let state = {};
try { state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { state = {}; }
let saveTimer = null;
function flush() { // atomic write: a crash mid-save can never leave a half-written file
  clearTimeout(saveTimer); saveTimer = null;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(state, null, 2));
    fs.renameSync(STATE_FILE + '.tmp', STATE_FILE);
  } catch (e) { console.error('Could not save state:', e.message); }
}
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 150); }

// relative changes (e.g. score +1) so two panels pressing at once never lose a point
function applyOps(ops) {
  for (const op of Array.isArray(ops) ? ops : []) {
    if (!op || typeof op.add !== 'string' || !/^[a-z0-9]+(\.[a-z0-9]+)*$/i.test(op.add)) continue;
    const keys = op.add.split('.'), last = keys.pop();
    let o = state;
    for (const k of keys) { if (!isObj(o[k])) o[k] = {}; o = o[k]; }
    let v = (Number(o[last]) || 0) + (Number(op.delta) || 0);
    if (Number.isFinite(op.min)) v = Math.max(op.min, v);
    if (Number.isFinite(op.max)) v = Math.min(op.max, v);
    o[last] = v;
  }
}

// only this app's own pages may change the overlay (blocks other websites open on the PC).
// A phone on the Wi-Fi opens the panel by the PC's IP, so an IP-literal Host is its own origin
// (a hostname is never accepted there: that blocks DNS-rebinding tricks).
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  if (o === `http://localhost:${PORT}` || o === `http://127.0.0.1:${PORT}`) return true;
  const host = req.headers.host || '';
  return /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(host) && o === `http://${host}`;
}

// ---------- phone access (control panel over the local Wi-Fi, behind a PIN) ----------
// Off by default. When on, the server also listens on the PC's LAN addresses; every request that
// does not come from this PC itself needs the login cookie, which is only given for the right PIN.
const PHONE_FILE = path.join(DATA_DIR, 'phone.json');
let phone = { on: false, pin: '', secret: '' };
try { phone = { ...phone, ...JSON.parse(fs.readFileSync(PHONE_FILE, 'utf8')) }; } catch { }
const newPin = () => String(crypto.randomInt(0, 1e6)).padStart(6, '0');
function savePhone() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(PHONE_FILE, JSON.stringify(phone, null, 2)); } catch (e) { console.error('Could not save phone settings:', e.message); }
}
if (!phone.pin || !phone.secret) { phone.pin = phone.pin || newPin(); phone.secret = phone.secret || crypto.randomBytes(24).toString('hex'); savePhone(); }
const phoneToken = () => crypto.createHmac('sha256', phone.secret).update(phone.pin).digest('hex');
const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
function lanIps() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || [])
    if ((a.family === 'IPv4' || a.family === 4) && !a.internal && !a.address.startsWith('169.254.')) out.push(a.address);
  return out;
}
function cookie(req, name) {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
}
const tries = new Map(); // ip -> { n, until }: 5 wrong PINs = 60 s lockout
const LOGIN_PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b0b12"><title>Stream Layout Manager · Phone</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b12;color:#ecebf5;font:15px system-ui,sans-serif}
form{width:min(320px,90vw);text-align:center}h1{font:900 italic 26px system-ui;letter-spacing:1px;text-transform:uppercase;margin:0 0 6px}
p{color:#8d8ca6;margin:0 0 18px}input{width:100%;box-sizing:border-box;height:58px;border-radius:12px;border:1px solid #2a2a3b;background:#14141e;color:#fff;
font:700 30px system-ui;letter-spacing:10px;text-align:center;outline:none}input:focus{border-color:#ffd600}
button{margin-top:12px;width:100%;height:50px;border:0;border-radius:12px;background:#ffd600;color:#0b0b12;font:800 16px system-ui;cursor:pointer}
#err{color:#ff6b6b;min-height:20px;margin-top:10px}</style></head><body>
<form id="f"><h1>Stream Layout Manager</h1><p>Enter the PIN shown in the app on your PC<br>(OBS tab → Phone remote)</p>
<input id="pin" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" autofocus>
<button>Open control panel</button><div id="err"></div></form>
<script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();
const r=await fetch('/api/pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:document.getElementById('pin').value.trim()})});
if(r.ok)location.replace('/control.html');else document.getElementById('err').textContent=(await r.json().catch(()=>({}))).error||'Wrong PIN';};</script></body></html>`;
const OFF_PAGE = `<!DOCTYPE html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b12;color:#ecebf5;font:15px system-ui;text-align:center;padding:20px">Phone access is off.<br>Turn it on in the app on your PC: OBS tab → Phone remote.</body>`;

// returns true when the request was answered here (login page, PIN check, refusal)
async function phoneGate(req, res, url) {
  if (isLocal(req)) return false;
  if (!phone.on) { send(res, 403, OFF_PAGE, 'text/html; charset=utf-8'); return true; }
  if (url.pathname === '/api/pin' && req.method === 'POST') {
    const ip = req.socket.remoteAddress, t = tries.get(ip) || { n: 0, until: 0 };
    if (Date.now() < t.until) { send(res, 429, { error: 'Too many wrong PINs. Wait a minute.' }); return true; }
    let pin = '';
    try { pin = String(JSON.parse((await readBody(req, 1e3)).toString('utf8') || '{}').pin || ''); } catch { }
    const a = Buffer.from(pin.padEnd(6).slice(0, 12)), b = Buffer.from(phone.pin.padEnd(6).slice(0, 12));
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      tries.delete(ip);
      send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `sf6pin=${phoneToken()}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict` });
    } else {
      t.n++; if (t.n >= 5) { t.n = 0; t.until = Date.now() + 60000; } tries.set(ip, t);
      send(res, 401, { error: 'Wrong PIN' });
    }
    return true;
  }
  const tok = cookie(req, 'sf6pin'), good = phoneToken();
  if (tok.length === good.length && crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(good))) {
    if (url.pathname.startsWith('/api/phone')) { send(res, 403, { error: 'Only from the PC' }); return true; }
    return false;
  }
  if (url.pathname.startsWith('/api/')) send(res, 401, { error: 'PIN needed' });
  else if (url.pathname === '/' || url.pathname.endsWith('.html')) send(res, 200, LOGIN_PAGE, 'text/html; charset=utf-8');
  else send(res, 401, 'PIN needed', 'text/plain');
  return true;
}

const lanServers = [];
function setLan(on) {
  while (lanServers.length) lanServers.pop().close();
  if (!on) return;
  for (const ip of lanIps()) {
    const s = http.createServer(handler);
    s.on('upgrade', onUpgrade);
    s.on('error', e => console.error(`Phone access: could not listen on ${ip}:${PORT} (${e.code})`));
    s.listen(PORT, ip);
    lanServers.push(s);
  }
}
const phoneInfo = () => ({ on: phone.on, pin: phone.pin, urls: lanIps().map(ip => `http://${ip}:${PORT}/`) });

// ---------- now playing: the Spotify desktop app's window title is "Artist - Song" while it plays ----------
// (no login: read from this PC's window list every 3 s while it's turned on; cover art from the iTunes search)
let musicBusy = false; const artCache = new Map();
function setMusic(patch) {
  const cur = state.music || {};
  if (Object.keys(patch).every(k => cur[k] === patch[k])) return;
  state = merge(state, { music: patch }); save(); broadcast({ from: 'music' });
}
async function musicArt(artist, title) {
  const key = artist + '\n' + title;
  if (!artCache.has(key)) {
    let url = '';
    try {
      const r = await fetch('https://itunes.apple.com/search?entity=song&limit=1&term=' + encodeURIComponent(artist + ' ' + title), { signal: AbortSignal.timeout(6000) });
      const j = await r.json();
      url = ((j.results || [])[0] || {}).artworkUrl100 || '';
      url = url.replace(/\/\d+x\d+bb\./, '/300x300bb.');
    } catch { }
    if (artCache.size > 300) artCache.clear();
    artCache.set(key, url);
  }
  const m = state.music || {};
  if (m.artist === artist && m.title === title) setMusic({ art: artCache.get(key) || '' });
}
function readSpotify() {
  const m = state.music || {};
  if (!m.on || musicBusy || process.platform !== 'win32') return;
  musicBusy = true;
  require('child_process').execFile('tasklist', ['/v', '/fo', 'csv', '/nh', '/fi', 'imagename eq Spotify.exe'], { windowsHide: true, timeout: 8000 }, (err, out) => {
    musicBusy = false;
    let artist = '', title = '', running = false;
    if (!err) for (const line of String(out).split(/\r?\n/)) {
      const cols = line.match(/"((?:[^"]|"")*)"/g);
      if (!cols || cols.length < 9) continue;
      running = true;
      const t = cols[cols.length - 1].slice(1, -1).replace(/""/g, '"');
      const i = t.indexOf(' - '); // paused / ads / home: "Spotify Premium", "Advertisement"…: no " - "
      if (i > 0) { artist = t.slice(0, i).trim(); title = t.slice(i + 3).trim(); }
    }
    const playing = !!(artist && title);
    const before = state.music || {};
    const changed = before.artist !== artist || before.title !== title;
    setMusic({ running, playing, artist, title, ...(changed ? { art: '' } : {}) });
    if (playing && changed && (state.music || {}).cover !== false) musicArt(artist, title);
  });
}
setInterval(readSpotify, 3000).unref();

const clients = new Set();
function broadcast(meta) {
  const json = JSON.stringify({ state, ...meta });
  const msg = `data: ${json}\n\n`;
  for (const res of clients) res.write(msg);
  for (const sock of wsClients) wsSend(sock, json);
}

// ---------- live updates over WebSocket (/api/ws) ----------
// Why not only the event stream (/api/events): OBS runs every browser source in
// one browser, and a browser keeps at most 6 normal connections open to one
// server. Each page holds its event stream open for good, so with 6 overlay
// sources in OBS nothing else (images, logos) could load any more.
// WebSockets don't count toward that limit.
const wsClients = new Set();
function wsFrame(text, opcode = 0x1) {
  const data = Buffer.from(text), n = data.length;
  const head = n < 126 ? Buffer.from([0x80 | opcode, n])
    : n < 65536 ? Buffer.from([0x80 | opcode, 126, n >> 8, n & 255])
    : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | opcode; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); return h; })();
  return Buffer.concat([head, data]);
}
function wsSend(sock, text) { if (!sock.destroyed) sock.write(wsFrame(text)); }
function onUpgrade(req, sock) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const key = req.headers['sec-websocket-key'];
  // same access rule as the rest: this PC, or a phone that entered the PIN
  const tok = cookie(req, 'sf6pin'), good = phoneToken();
  const allowed = isLocal(req) || (phone.on && tok.length === good.length && crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(good)));
  if (url.pathname !== '/api/ws' || !key || !allowed) { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.setNoDelay(true);
  wsClients.add(sock);
  wsSend(sock, JSON.stringify({ state }));
  const ping = setInterval(() => { if (!sock.destroyed) sock.write(wsFrame('', 0x9)); }, 15000);
  const bye = () => { clearInterval(ping); wsClients.delete(sock); };
  // the pages never send anything but pongs and close: read frames only to answer a close
  let buf = Buffer.alloc(0);
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      const op = buf[0] & 15, masked = buf[1] & 128;
      let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (masked) off += 4;
      if (len > 1e6) { sock.destroy(); return; }
      if (buf.length < off + len) return;
      buf = buf.subarray(off + len);
      if (op === 0x8) { sock.end(wsFrame('', 0x8)); bye(); return; }
    }
  });
  sock.on('close', bye);
  sock.on('error', bye);
}


function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    let over = false;
    req.on('data', c => { size += c.length; if (size > limit) over = true; else chunks.push(c); });
    req.on('end', () => over ? reject(Object.assign(new Error('File is too large'), { status: 413 })) : resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function handler(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (await phoneGate(req, res, url)) return;
    if (url.pathname === '/api/phone') { // phone access settings: this PC only (phoneGate refuses others)
      if (req.method === 'POST') {
        if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden origin' });
        const body = JSON.parse((await readBody(req, 1e3)).toString('utf8') || '{}');
        if (body.newPin) { phone.pin = newPin(); } // also logs out every phone (the cookie depends on the PIN)
        if (typeof body.on === 'boolean' && body.on !== phone.on) { phone.on = body.on; setLan(phone.on); }
        savePhone();
      }
      return send(res, 200, phoneInfo());
    }
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`retry: 1000\ndata: ${JSON.stringify({ state })}\n\n`);
      clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 15000);
      req.on('close', () => { clearInterval(ping); clients.delete(res); });
      return;
    }
    if (url.pathname === '/api/state' && req.method === 'GET') return send(res, 200, state);
    // Twitch markers (twitch.js): this PC only
    if (url.pathname.startsWith('/api/twitch/')) {
      if (!sameOrigin(req) || !isLocal(req)) return send(res, 403, { error: 'Only on this PC' });
      const route = url.pathname.slice('/api/twitch/'.length);
      const body = req.method === 'POST' ? JSON.parse((await readBody(req, 1e4)).toString('utf8') || '{}') : {};
      try {
        if (route === 'status') return send(res, 200, await twitch.status());
        if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
        if (route === 'client') return send(res, 200, twitch.setClient(body.clientId));
        if (route === 'connect') return send(res, 200, await twitch.connect(body.token));
        if (route === 'disconnect') return send(res, 200, twitch.disconnect());
        if (route === 'on') return send(res, 200, twitch.setOn(body.on));
        if (route === 'marker') return send(res, 200, await twitch.marker(body.description));
      } catch (e) { return send(res, 200, { error: 'Could not reach Twitch' }); }
      return send(res, 404, { error: 'Unknown Twitch action' });
    }
    if (url.pathname.startsWith('/api/startgg/')) {
      if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden origin' });
      const route = url.pathname.slice('/api/startgg/'.length);
      const body = req.method === 'POST' ? JSON.parse((await readBody(req, 1e5)).toString('utf8') || '{}') : {};
      // start.gg event ids are numbers, Challonge ones "cg:<tournament>": same routes, same answers
      const rawId = String(url.searchParams.get('eventId') || '');
      const isCg = /^cg:/.test(rawId);
      const eventId = isCg ? 'cg:' + rawId.slice(3).replace(/[^a-zA-Z0-9_-]/g, '') : rawId.replace(/\D/g, '');
      const src = isCg ? challonge : startgg;
      if (route === 'status') { const [a, b] = await Promise.all([startgg.status(), challonge.status()]); return send(res, 200, { ...a, challonge: b }); }
      if (route === 'token' && req.method === 'POST') return send(res, 200, await startgg.connect(body.token));
      if (route === 'challonge-key' && req.method === 'POST') return send(res, 200, await challonge.connect(body.key));
      if (route === 'lookup' && req.method === 'POST') return send(res, 200, challonge.isUrl(body.url) ? await challonge.lookup(body.url) : await startgg.lookup(body.url, body.game));
      if (route === 'sets' && eventId) return send(res, 200, await src.sets(eventId));
      if (route === 'entrants' && eventId) return send(res, 200, await src.entrants(eventId));
      if (route === 'bracket' && eventId) return send(res, 200, await src.bracket(eventId, url.searchParams.get('groupId') || ''));
      if (route === 'pools' && eventId) return send(res, 200, await src.pools(eventId, url.searchParams.get('phaseId') || '', Math.max(0, Math.min(32, Number(url.searchParams.get('advance')) || 0))));
      return send(res, 404, { error: 'Unknown start.gg action' });
    }
    if (req.method === 'POST' && !sameOrigin(req)) return send(res, 403, { error: 'Forbidden origin' });
    if (url.pathname === '/api/state' && req.method === 'POST') {
      if (!/^application\/json/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Expected JSON' });
      const body = JSON.parse((await readBody(req, 1e6)).toString('utf8') || '{}');
      if (body.replace) state = isObj(body.patch) ? body.patch : {};
      else if (isObj(body.patch)) state = merge(state, body.patch);
      applyOps(body.ops);
      save();
      broadcast({ from: body.from, seq: body.seq });
      return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/layouts') {
      if (req.method === 'POST') {
        const L = cleanLayout(JSON.parse((await readBody(req, 2e6)).toString('utf8') || '{}'));
        if (!L) return send(res, 400, { error: 'Not a layout' });
        const i = layouts.findIndex(x => x.id === L.id);
        if (i >= 0) layouts[i] = L; else layouts.push(L);
        saveLayouts();
      } else if (req.method === 'DELETE') {
        if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden origin' });
        const id = url.searchParams.get('id');
        layouts = layouts.filter(x => x.id !== id); saveLayouts();
      }
      return send(res, 200, layouts);
    }
    if (url.pathname === '/api/presets') {
      if (req.method === 'POST' || req.method === 'DELETE') { if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden origin' }); }
      if (req.method === 'POST') {
        const P = cleanPreset(JSON.parse((await readBody(req, 2e6)).toString('utf8') || '{}'));
        if (!P) return send(res, 400, { error: 'Not a preset' });
        const i = presets.findIndex(x => x.id === P.id);
        if (i >= 0) presets[i] = P; else presets.push(P);
        if (presets.length > 50) return send(res, 400, { error: 'Up to 50 presets' });
        savePresets();
      } else if (req.method === 'DELETE') {
        const id = url.searchParams.get('id');
        presets = presets.filter(x => x.id !== id); savePresets();
      }
      return send(res, 200, presets);
    }
    // a replay / highlight OBS just saved: move it to <its folder>/Replays by set/<day event>/<round - players>/
    // (moved, never deleted; OBS on another PC = the file isn't here, it stays where OBS put it)
    // the live video on a YouTube channel (chat for "youtube.com/@name"): read from the channel's /live page
    if (url.pathname === '/api/ytlive' && req.method === 'GET') {
      if (!isLocal(req)) return send(res, 403, { error: 'Only on this PC' });
      const c = String(url.searchParams.get('c') || '');
      if (!/^(@[\w.-]{3,30}|channel\/UC[\w-]{22})$/.test(c)) return send(res, 400, { error: 'Not a YouTube channel' });
      try {
        const r = await fetch('https://www.youtube.com/' + c + '/live', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', 'Accept-Language': 'en', Cookie: 'SOCS=CAI; CONSENT=YES+' }, redirect: 'follow', signal: AbortSignal.timeout(10000) });
        if (r.status === 404) return send(res, 200, { error: 'No YouTube channel ' + c });
        const html = await r.text();
        const canon = (/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/.exec(html) || [])[1];
        // live now, or the next scheduled stream (its chat opens before it starts)
        if (canon) return send(res, 200, { videoId: canon, live: /"isLiveNow":true/.test(html) });
        return send(res, 200, { error: 'Not live right now' });
      } catch (e) { return send(res, 200, { error: 'Could not reach YouTube' }); }
    }
    // a saved clip for the highlights review (preview in the panel): only clips the app filed itself, seekable
    if (url.pathname === '/api/clip/file' && req.method === 'GET') {
      if (!isLocal(req)) return send(res, 403, { error: 'Only on this PC' });
      const p = String(url.searchParams.get('p') || '');
      if (!clipFiles.has(p)) return send(res, 404, { error: 'Not a saved clip' });
      let size; try { size = fs.statSync(p).size; } catch { return send(res, 404, { error: 'The clip is gone' }); }
      const type = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska' }[path.extname(p).toLowerCase()] || 'application/octet-stream';
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (m) {
        let a = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2] || 0)), b = m[1] && m[2] ? Number(m[2]) : size - 1;
        if (a >= size || a > b) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
        b = Math.min(b, size - 1);
        res.writeHead(206, { 'Content-Type': type, 'Content-Length': b - a + 1, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
        return fs.createReadStream(p, { start: a, end: b }).pipe(res);
      }
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
      return fs.createReadStream(p).pipe(res);
    }
    if (url.pathname === '/api/clip' && req.method === 'POST') {
      if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden origin' });
      const b = JSON.parse((await readBody(req, 1e4)).toString('utf8') || '{}');
      const src = String(b.path || '');
      const VIDEO = /\.(mkv|mp4|mov|flv|ts|m4v|webm)$/i;
      if (!path.isAbsolute(src) || !VIDEO.test(src)) return send(res, 400, { error: 'Not a video file' });
      let info; try { info = fs.statSync(src); } catch { return send(res, 404, { error: 'The clip is not on this PC' }); }
      if (!info.isFile()) return send(res, 400, { error: 'Not a video file' });
      const clean = s => String(s || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80) || 'Set';
      const dir = path.join(path.dirname(src), 'Replays by set', ...(Array.isArray(b.folders) ? b.folders : []).slice(0, 2).map(clean));
      fs.mkdirSync(dir, { recursive: true });
      const n = fs.readdirSync(dir).filter(f => VIDEO.test(f)).length + 1;
      const dest = path.join(dir, `${String(n).padStart(2, '0')} ${b.kind === 'highlight' ? 'Highlight' : 'Replay'} - ${path.basename(src)}`);
      for (let i = 0; ; i++) { // OBS may still hold the file for a moment
        try { fs.renameSync(src, dest); break; }
        catch (e) { if (i >= 8 || !/EBUSY|EPERM|EACCES/.test(e.code || '')) return send(res, 500, { error: e.message }); await new Promise(r => setTimeout(r, 250)); }
      }
      clipFiles.add(dest);
      return send(res, 200, { path: dest, url: '/api/clip/file?p=' + encodeURIComponent(dest) });
    }
    // ---------- settings backup: everything to move to another PC, minus logins ----------
    // Out: start.gg token, Challonge key, phone PIN (each PC signs in by itself). Only from this PC.
    if (url.pathname === '/api/backup/export' && req.method === 'POST') {
      if (!sameOrigin(req) || !isLocal(req)) return send(res, 403, { error: 'Only on this PC' });
      const body = JSON.parse((await readBody(req, 2e7)).toString('utf8') || '{}');
      flush();
      const files = [];
      const json = (name, v) => files.push({ name, data: Buffer.from(JSON.stringify(v, null, 1)) });
      json('manifest.json', { app: 'Stream Layout Manager', format: 1, version: String(body.version || ''), created: new Date().toISOString(),
        panel: isObj(body.panel) ? body.panel : {}, desktop: isObj(body.desktop) ? body.desktop : null });
      json('state.json', state); json('layouts.json', layouts); json('presets.json', presets); json('history.json', history);
      let up = [];
      try { up = fs.readdirSync(UPLOAD_DIR, { withFileTypes: true }).filter(d => d.isFile()); } catch { }
      for (const d of up) files.push({ name: 'uploads/' + d.name, data: fs.readFileSync(path.join(UPLOAD_DIR, d.name)) });
      const zipped = require('./zip.js').build(files);
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': zipped.length, 'Cache-Control': 'no-store' });
      return res.end(zipped);
    }
    if (url.pathname === '/api/backup/import' && req.method === 'POST') {
      if (!sameOrigin(req) || !isLocal(req)) return send(res, 403, { error: 'Only on this PC' });
      let entries;
      try { entries = require('./zip.js').parse(await readBody(req, 2e9)); } catch (e) { return send(res, 400, { error: 'Not a settings backup: ' + e.message }); }
      const get = n => entries.find(e => e.name === n);
      const read = n => { const e = get(n); if (!e) return undefined; try { return JSON.parse(e.data.toString('utf8')); } catch { return undefined; } };
      const man = read('manifest.json');
      if (!isObj(man) || man.app !== 'Stream Layout Manager') return send(res, 400, { error: 'Not a Stream Layout Manager settings backup' });
      // uploads first (the state points at them); file names only, no folders
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      let nUp = 0;
      for (const e of entries) {
        const m = /^uploads\/([A-Za-z0-9._-]{1,120})$/.exec(e.name);
        if (!m || m[1].startsWith('.')) continue;
        fs.writeFileSync(path.join(UPLOAD_DIR, m[1]), e.data); nUp++;
      }
      const st = read('state.json');
      if (isObj(st)) { state = st; flush(); broadcast({ from: 'backup' }); }
      const L = read('layouts.json');
      if (Array.isArray(L)) { layouts = L.map(cleanLayout).filter(Boolean); saveLayouts(); }
      const Pr = read('presets.json');
      if (Array.isArray(Pr)) { presets = Pr.map(cleanPreset).filter(Boolean).slice(0, 50); savePresets(); }
      const H = read('history.json');
      if (Array.isArray(H)) { history = H.map(cleanSet).slice(-1000); saveHistory(); }
      return send(res, 200, { ok: true, version: man.version || '', created: man.created || '', uploads: nUp, layouts: layouts.length, presets: presets.length,
        panel: isObj(man.panel) ? man.panel : {}, desktop: isObj(man.desktop) ? man.desktop : null });
    }
    if (url.pathname === '/api/history') {
      if (req.method === 'POST') {
        history.push(cleanSet(JSON.parse((await readBody(req, 1e4)).toString('utf8') || '{}')));
        if (history.length > 1000) history = history.slice(-1000);
        saveHistory();
      } else if (req.method === 'DELETE') {
        if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden origin' });
        history = []; saveHistory();
      }
      return send(res, 200, history);
    }
    if (url.pathname === '/api/upload' && req.method === 'POST') {
      const type = (req.headers['content-type'] || '').split(';')[0];
      const ext = IMG_EXT[type] || FONT_EXT[type] || VIDEO_EXT[type];
      if (!ext) return send(res, 400, { error: 'Unsupported file type' });
      const buf = await readBody(req, VIDEO_EXT[type] ? 300e6 : 15e6);
      if (ext === '.webm' && buf.subarray(0, 4).toString('hex') !== '1a45dfa3') return send(res, 400, { error: 'Not a WebM video' });
      if (ext === '.mp4' && buf.subarray(4, 8).toString('latin1') !== 'ftyp') return send(res, 400, { error: 'Not an MP4 video' });
      if (FONT_MAGIC[ext] && !FONT_MAGIC[ext].includes(buf.subarray(0, 4).toString('hex'))) return send(res, 400, { error: 'Not a font file' });
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const slot = (url.searchParams.get('slot') || 'logo').replace(/[^a-z0-9]/gi, '').slice(0, 20) || 'logo';
      // the event logo replaces the previous one; team logos are kept (saved player profiles point at them)
      if (slot === 'logo') for (const f of fs.readdirSync(UPLOAD_DIR)) if (f.startsWith('logo-')) fs.unlinkSync(path.join(UPLOAD_DIR, f));
      const name = `${slot}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
      return send(res, 200, { url: `/uploads/${name}` });
    }

    // static files
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/control.html';
    const isUpload = rel.startsWith('/uploads/');
    const base = path.resolve(isUpload ? DATA_DIR : ROOT);
    const file = path.normalize(path.join(base, rel));
    const ext = path.extname(file).toLowerCase();
    // serve only the overlay's own web files: no data, config, dependencies or odd Windows paths
    const blocked = !file.startsWith(base + path.sep) || rel.includes(':') || !MIME[ext] || ext === '.json'
      || /(^|[\\/])(node_modules|dist|\.[^\\/]*)([\\/]|$)/i.test(path.relative(base, file));
    if (blocked) return send(res, 403, 'Forbidden', 'text/plain');
    if (isUpload && (ext === '.mp4' || ext === '.webm')) { // videos: byte ranges, so they stream and loop smoothly
      return fs.stat(file, (err, stat) => {
        if (err) return send(res, 404, 'Not found', 'text/plain');
        const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        let start = 0, end = stat.size - 1;
        if (m) { if (m[1]) start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); if (!m[1] && m[2]) { start = Math.max(0, stat.size - Number(m[2])); end = stat.size - 1; } }
        if (start > end || start >= stat.size) { res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); return res.end(); }
        res.writeHead(m ? 206 : 200, { 'Content-Type': MIME[ext], 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
          ...(m ? { 'Content-Range': `bytes ${start}-${end}/${stat.size}` } : {}) });
        fs.createReadStream(file, { start, end }).pipe(res);
      });
    }
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, 'Not found', 'text/plain');
      send(res, 200, data, MIME[ext], isUpload ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {});
    });
  } catch (e) {
    send(res, e.status || 500, { error: String(e.message || e) });
  }
}
const server = http.createServer(handler);
server.on('upgrade', onUpgrade);

function start({ quiet = false, open = false } = {}) {
  return new Promise((resolve, reject) => {
    server.once('error', e => {
      if (e.code === 'EADDRINUSE') { if (!quiet) console.error(`
  Port ${PORT} is already in use. The overlay server is probably already running.
`); resolve({ port: PORT, already: true }); }
      else reject(e);
    });
    server.listen(PORT, '127.0.0.1', () => {
      if (!quiet) console.log(`
  ===========================================
   SF6 OVERLAY SERVER RUNNING
  ===========================================
   Control panel : http://localhost:${PORT}/control.html
   OBS in-game   : http://localhost:${PORT}/overlay.html
   OBS break     : http://localhost:${PORT}/overlay.html?scene=break

   Keep this window open while streaming.
  ===========================================
`);
      if (phone.on) setLan(true);
      if (open && process.platform === 'win32') require('child_process').exec(`start "" "http://localhost:${PORT}/control.html"`);
      resolve({ port: PORT, already: false });
    });
  });
}

module.exports = { start, flush, PORT };
if (require.main === module) start({ open: process.argv.includes('--open') }).catch(e => { console.error(e); process.exit(1); });
