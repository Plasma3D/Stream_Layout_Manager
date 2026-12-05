// SF6 Stream Overlay - local server (no dependencies, Node 18+)
// Serves the overlay files and keeps every OBS source / control panel in sync.
const http = require('http');
const fs = require('fs');
const path = require('path');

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
};
const startgg = require('./startgg.js')(DATA_DIR);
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

// only this app's own pages may change the overlay (blocks other websites open on the PC)
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  return o === `http://localhost:${PORT}` || o === `http://127.0.0.1:${PORT}`;
}

const clients = new Set();
function broadcast(meta) {
  const msg = `data: ${JSON.stringify({ state, ...meta })}\n\n`;
  for (const res of clients) res.write(msg);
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`retry: 1000\ndata: ${JSON.stringify({ state })}\n\n`);
      clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 15000);
      req.on('close', () => { clearInterval(ping); clients.delete(res); });
      return;
    }
    if (url.pathname === '/api/state' && req.method === 'GET') return send(res, 200, state);
    if (url.pathname.startsWith('/api/startgg/')) {
      if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden origin' });
      const route = url.pathname.slice('/api/startgg/'.length);
      const body = req.method === 'POST' ? JSON.parse((await readBody(req, 1e5)).toString('utf8') || '{}') : {};
      const eventId = String(url.searchParams.get('eventId') || '').replace(/\D/g, '');
      if (route === 'status') return send(res, 200, await startgg.status());
      if (route === 'token' && req.method === 'POST') return send(res, 200, await startgg.connect(body.token));
      if (route === 'lookup' && req.method === 'POST') return send(res, 200, await startgg.lookup(body.url));
      if (route === 'sets' && eventId) return send(res, 200, await startgg.sets(eventId));
      if (route === 'entrants' && eventId) return send(res, 200, await startgg.entrants(eventId));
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
    if (url.pathname === '/api/upload' && req.method === 'POST') {
      const type = (req.headers['content-type'] || '').split(';')[0];
      const ext = IMG_EXT[type];
      if (!ext) return send(res, 400, { error: 'Unsupported image type' });
      const buf = await readBody(req, 15e6);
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
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, 'Not found', 'text/plain');
      send(res, 200, data, MIME[ext], isUpload ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {});
    });
  } catch (e) {
    send(res, e.status || 500, { error: String(e.message || e) });
  }
});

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
      if (open && process.platform === 'win32') require('child_process').exec(`start "" "http://localhost:${PORT}/control.html"`);
      resolve({ port: PORT, already: false });
    });
  });
}

module.exports = { start, flush, PORT };
if (require.main === module) start({ open: process.argv.includes('--open') }).catch(e => { console.error(e); process.exit(1); });
