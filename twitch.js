// Twitch: stream markers (each saved highlight drops a marker in the VOD).
// The token comes from Twitch's own sign-in (desktop app, Settings → Twitch markers) and is kept
// in twitch.json on this PC only (not in settings exports).
const fs = require('fs');
const path = require('path');

module.exports = function createTwitch(dataDir) {
  const FILE = path.join(dataDir, 'twitch.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch { cfg = {}; }
  const save = () => { fs.writeFileSync(FILE + '.tmp', JSON.stringify(cfg)); fs.renameSync(FILE + '.tmp', FILE); };
  const clean = v => String(v || '').trim();

  async function validate(token) {
    const r = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: 'OAuth ' + token }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return r.json(); // { client_id, login, user_id, scopes, expires_in }
  }
  async function status() {
    return { clientId: cfg.clientId || '', connected: !!cfg.token, login: cfg.login || '', on: cfg.on !== false, expired: !!cfg.expired };
  }
  function setClient(id) {
    id = clean(id);
    if (id && !/^[a-z0-9]{20,40}$/i.test(id)) return { error: 'That is not a Twitch Client ID (letters and numbers, about 30 long)' };
    if (id !== cfg.clientId) { cfg = { clientId: id, on: cfg.on }; save(); }
    return status();
  }
  async function connect(token) {
    token = clean(token);
    if (!/^[a-z0-9]{20,60}$/i.test(token)) return { error: 'Twitch sign-in did not finish' };
    const v = await validate(token).catch(() => null);
    if (!v || !v.user_id) return { error: 'Twitch did not accept the sign-in' };
    if (cfg.clientId && v.client_id !== cfg.clientId) return { error: 'The sign-in belongs to a different Client ID' };
    if (!(v.scopes || []).includes('channel:manage:broadcast')) return { error: 'Twitch did not give permission for markers' };
    cfg = { ...cfg, token, userId: v.user_id, login: v.login, expired: false };
    save();
    return status();
  }
  function disconnect() { cfg = { clientId: cfg.clientId, on: cfg.on }; save(); return status(); }
  function setOn(on) { cfg.on = !!on; save(); return status(); }
  // a marker at the current point of the live stream
  async function marker(description) {
    if (!cfg.token || cfg.on === false) return { skipped: true };
    const r = await fetch('https://api.twitch.tv/helix/streams/markers', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'Client-Id': cfg.clientId, Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: cfg.userId, description: clean(description).slice(0, 140) }),
    });
    if (r.status === 401) { cfg.expired = true; save(); return { error: 'Twitch sign-in expired: Settings → Twitch markers → Connect' }; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { error: r.status === 404 ? 'Not live on Twitch' : (j.message || 'Twitch error ' + r.status) };
    return { ok: true, at: ((j.data || [])[0] || {}).position_seconds };
  }
  return { status, setClient, connect, disconnect, setOn, marker };
};
