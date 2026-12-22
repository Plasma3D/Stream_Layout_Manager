// Shared state + live sync between the control panel and the overlays.
// Server mode (http://localhost:3005): Server-Sent Events + POST.
// File mode (opened straight from disk): localStorage + BroadcastChannel (same browser only).
(function () {
  const DEFAULT_STATE = {
    p1: { name: 'PLAYER 1', team: '', pronouns: '', country: '', teamLogo: '', photo: '', score: 0, tag: '', char: '' },
    p2: { name: 'PLAYER 2', team: '', pronouns: '', country: '', teamLogo: '', photo: '', score: 0, tag: '', char: '' },
    round: 'WINNERS ROUND 1',
    bestOf: 3,
    event: 'FIGHT NIGHT',
    logo: '',
    casters: '',          // what the overlays show: caster1 & caster2
    caster1: '',
    caster2: '',
    castersTitle: 'COMMENTARY', // title of the commentary screen (?scene=casters)
    bracketTitle: 'BRACKET',    // title of the bracket screen (?scene=bracket)
    playcamTitle: 'PLAYER CAM', // title of the play cam screen (?scene=playcam)
    poolsTitle: 'POOLS',        // title of the pools screen (?scene=pools)
    replayTitle: 'INSTANT REPLAY', // title of the replay screen (?scene=replay)
    soonTitle: 'STARTING SOON',    // title of the starting soon screen (?scene=soon)
    soon: { at: 0, scene: '' },
    brbTitle: 'BE RIGHT BACK',     // title of the be right back screen (?scene=brb)
    brb: { at: 0, scene: '' },     // its countdown: back at (ms) and the OBS scene to switch to then
    chatmsg: { secs: 12, author: '', text: '', platform: '', color: '', id: 0, until: 0 }, // a chat message on stream (Alt+click in the Chat column)
    music: { on: false, cover: true, artist: '', title: '', art: '', playing: false }, // now playing (Spotify on this PC)    // countdown: when the stream starts (ms) and the OBS scene to switch to then
    replay: { slow: false, caption: '' },    // replay screen: SLOW MO tag (set by the panel when it plays a slowed clip)
    bracket: { groupId: '', advance: 0 },   // start.gg phase group shown there ('' = pick automatically)
    social: '',
    ondeck: '',
    ticker: 'Welcome to the stream! Follow for more tournament action.',
    status: 'UP NEXT',
    board: { show: true, bottom: true, corners: true },
    brk: { cams: true },
    style: 'neon',
    res: 1080, // OBS canvas height (720 / 1080 / 1440 / 2160): sizes shown in the panel and editor; overlays scale to any 16:9 size by themselves
    game: 'sf6',
    theme: { p1: '#ff2e63', p2: '#00d4ff', accent: '#ffd600' },
    sgg: { eventId: '', event: '', tournament: '', logo: '' },
    cmd: { name: '', id: 0 },
  };

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function merge(a, b) {
    const out = { ...(isObj(a) ? a : {}) };
    for (const k of Object.keys(isObj(b) ? b : {})) {
    if ((b[k] === null || b[k] === undefined) && isObj(out[k])) continue; // ignore broken values
    out[k] = isObj(b[k]) && isObj(out[k]) ? merge(out[k], b[k]) : b[k];
  }
    return out;
  }
  const clone = o => JSON.parse(JSON.stringify(o));

  const serverMode = location.protocol.startsWith('http');
  const KEY = 'sf6ov:state';
  const me = Math.random().toString(36).slice(2);
  let seq = 0;
  let raw = {};
  let state = merge(DEFAULT_STATE, {});
  const listeners = new Set();
  const statusListeners = new Set();
  let status = 'connecting';

  function setStatus(s) { status = s; statusListeners.forEach(f => f(s)); }
  let ready = false; // a state came from the server (pages that start listening late render it at once)
  function apply(next) {
    ready = true;
    raw = next || {};
    state = merge(DEFAULT_STATE, raw);
    listeners.forEach(f => f(state));
  }

  let bc = null;
  if (serverMode && /[?&]snap=1/.test(location.search)) {
    // one-shot render for screenshots: no live connection
    fetch('/api/state').then(r => r.json()).then(s => { setStatus('live'); apply(s); });
  } else if (serverMode) {
    // Live updates over a WebSocket, not an event stream: OBS runs all browser
    // sources in one browser, which keeps at most 6 normal connections open to
    // the app; one held open per overlay left none for images once OBS had 6
    // overlay sources. WebSockets don't count toward that limit.
    // OBS pages (overlay, transition): when the app comes back after being closed,
    // reload once. Images asked for while it was down (logos, style textures)
    // failed, and the browser source would never ask for them again.
    const reloadOnReturn = /\/(overlay|transition)\.html$/.test(location.pathname);
    const wsUrl = location.origin.replace(/^http/, 'ws') + '/api/ws';
    let opened = false, lost = false;
    (function connect() {
      const ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        if (lost && reloadOnReturn) return location.reload();
        opened = true;
        setStatus('live');
        // changes made while the server was down: push them now instead of losing them
        if (unsynced) { unsynced = false; post({ replace: true, patch: raw }); }
      };
      ws.onmessage = e => {
        const msg = JSON.parse(e.data);
        if (msg.from === me && msg.seq < seq) return; // stale echo of our own change
        setStatus('live');
        apply(msg.state);
      };
      ws.onclose = () => { if (opened) lost = true; setStatus('offline'); setTimeout(connect, 1000); };
    })();
  } else {
    try { raw = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { raw = {}; }
    state = merge(DEFAULT_STATE, raw);
    try { bc = new BroadcastChannel(KEY); bc.onmessage = e => apply(e.data); } catch { }
    window.addEventListener('storage', e => { if (e.key === KEY && e.newValue) apply(JSON.parse(e.newValue)); });
    setTimeout(() => { setStatus('local'); apply(raw); }, 0);
  }

  let unsynced = false;
  function post(body) {
    seq++;
    return fetch('/api/state', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, from: me, seq }),
    }).then(r => { if (!r.ok) throw new Error(r.status); }).catch(() => { unsynced = true; setStatus('offline'); });
  }

  // relative change, e.g. add('p1.score', 1, 0, 3): safe when two panels press at once
  function add(path, delta, min, max) {
    const keys = path.split('.'), last = keys.pop();
    const next = JSON.parse(JSON.stringify(raw));
    let o = next; for (const k of keys) { if (!isObj(o[k])) o[k] = {}; o = o[k]; }
    const cur = Number(o[last] ?? keys.reduce((a, k) => a?.[k], DEFAULT_STATE)?.[last]) || 0;
    o[last] = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, cur + delta));
    if (serverMode) { apply(next); post({ ops: [{ add: path, delta, min, max }] }); }
    else update({}, false, next);
  }

  function update(patch, replace = false, whole = null) {
    const next = whole || (replace ? patch : merge(raw, patch));
    apply(next);
    if (serverMode) {
      post(replace ? { replace: true, patch: next } : { patch });
    } else {
      localStorage.setItem(KEY, JSON.stringify(next));
      if (bc) bc.postMessage(next);
    }
  }

  async function upload(file, slot = 'logo') {
    if (serverMode) {
      const r = await fetch('/api/upload?slot=' + encodeURIComponent(slot), { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Upload failed');
      return j.url;
    }
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
  }

  window.Sync = {
    DEFAULT_STATE: clone(DEFAULT_STATE),
    get state() { return state; },
    get status() { return status; },
    get ready() { return ready; },
    serverMode,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    onStatus(fn) { statusListeners.add(fn); fn(status); return () => statusListeners.delete(fn); },
    update, add, upload, merge, clone,
    reset() { update({}, true); },
  };
})();
