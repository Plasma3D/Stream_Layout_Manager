(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const patchOf = (path, val) => path.split('.').reduceRight((acc, k) => ({ [k]: acc }), val);

  const ROUNDS = ['Pools', 'Winners Round 1', 'Winners Quarter-Finals', 'Winners Semi-Finals', 'Winners Finals',
    'Losers Round 1', 'Losers Quarter-Finals', 'Losers Semi-Finals', 'Losers Finals', 'Grand Finals', 'Grand Finals Reset',
    'Top 8', 'Exhibition', 'Casuals'];
  const STATUSES = ['UP NEXT', 'STARTING SOON', 'BE RIGHT BACK', 'TECHNICAL PAUSE', 'THANKS FOR WATCHING'];
  const THEMES = [
    ['SF6 Neon', '#ff2e63', '#00d4ff', '#ffd600'],
    ['Classic', '#e8202a', '#1e6bff', '#ffffff'],
    ['Violet Gold', '#c084fc', '#22d3ee', '#fbbf24'],
    ['Toxic', '#a3e635', '#f472b6', '#facc15'],
    ['Inferno', '#ff5a1f', '#ffcc00', '#ff2e63'],
    ['Ice', '#7dd3fc', '#a78bfa', '#e0f2fe'],
    ['16-bit Arcade', '#e83820', '#2860f8', '#f8d838'],
  ];
  const STYLE_PALETTE = { neon: ['#ff2e63', '#00d4ff', '#ffd600'], retro: ['#e83820', '#2860f8', '#f8d838'], pro: ['#e8304a', '#2f80ff', '#ffd400'], skate: ['#e2382b', '#2b7de0', '#f2c12e'], tv70: ['#c8462c', '#2f7f8a', '#e8a33d'] };

  let st = Sync.state;
  const dirty = new Map();
  const update = p => Sync.update(p);

  // ---------- toast ----------
  let toastT;
  function toast(msg, ms = 1800) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
  }

  // ---------- preferences (this device; the desktop app shows them in Settings) ----------
  const PREFS_KEY = 'sf6ov:prefs';
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch { prefs = {}; }
  const PREF_DEFAULTS = { confirm: true, sound: true, obsAuto: true };
  const pref = k => (prefs[k] === undefined ? PREF_DEFAULTS[k] : prefs[k]);
  function setPref(k, v) { prefs[k] = v; try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { } }

  // Reset / Next set wipe the score: with "Ask first" on, the first press only asks (buttons, keys and hotkeys alike)
  let armed = '', armedT;
  function confirmed(id, label) {
    if (!pref('confirm')) return true;
    if (armed === id) { armed = ''; clearTimeout(armedT); return true; }
    armed = id; clearTimeout(armedT); armedT = setTimeout(() => { armed = ''; }, 3000);
    toast(`Press ${label} again to confirm`, 3000);
    return false;
  }

  // ---------- set history (saved by the server, shared with the phone) ----------
  let history = [];
  const fmtTime = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const fmtDate = t => new Date(t).toLocaleDateString();
  function renderHistory() {
    const list = $('#histList'); if (!list) return;
    $('#histCount').textContent = history.length ? `${history.length} set${history.length === 1 ? '' : 's'}` : '';
    list.innerHTML = '';
    if (!history.length) { list.innerHTML = '<p class="hint">No sets yet. A set is saved here when you press <b>Next set</b>.</p>'; return; }
    for (const h of history.slice(-100).reverse()) {
      const row = document.createElement('div'); row.className = 'hist';
      const w = h.p1.score > h.p2.score ? 1 : h.p2.score > h.p1.score ? 2 : 0;
      const t = document.createElement('span'); t.className = 'hist-t'; t.textContent = fmtTime(h.t); t.title = fmtDate(h.t);
      const r = document.createElement('span'); r.className = 'hist-r'; r.textContent = h.round + (h.bestOf ? ` · BO${h.bestOf}` : '');
      const m = document.createElement('span'); m.className = 'hist-m';
      const n1 = document.createElement('b'); n1.textContent = h.p1.name; n1.className = w === 1 ? 'win' : '';
      const sc = document.createElement('span'); sc.className = 'hist-s'; sc.textContent = `${h.p1.score} – ${h.p2.score}`;
      const n2 = document.createElement('b'); n2.textContent = h.p2.name; n2.className = w === 2 ? 'win' : '';
      m.append(n1, sc, n2); row.append(t, r, m); list.append(row);
    }
  }
  async function loadHistory() {
    try { const r = await fetch('/api/history', { cache: 'no-store' }); if (r.ok) history = await r.json(); } catch { }
    renderHistory();
  }
  async function recordSet(s) {
    const pl = p => ({ name: String(s[p].name || p.toUpperCase()), team: String(s[p].team || ''), char: String(s[p].char || ''), score: Number(s[p].score) || 0 });
    const entry = { event: String(s.event || ''), round: String(s.round || ''), bestOf: Number(s.bestOf) || 0, game: String(s.game || ''), p1: pl('p1'), p2: pl('p2') };
    try {
      const r = await fetch('/api/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) });
      if (r.ok) history = await r.json();
    } catch { }
    renderHistory();
  }
  function exportHistory() {
    const q = v => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [['Date', 'Time', 'Event', 'Round', 'Best of', 'Player 1', 'Team 1', 'Character 1', 'Score 1', 'Score 2', 'Player 2', 'Team 2', 'Character 2', 'Winner']];
    for (const h of history) rows.push([fmtDate(h.t), fmtTime(h.t), h.event, h.round, h.bestOf || '', h.p1.name, h.p1.team, h.p1.char || '', h.p1.score, h.p2.score, h.p2.name, h.p2.team, h.p2.char || '',
      h.p1.score > h.p2.score ? h.p1.name : h.p2.score > h.p1.score ? h.p2.name : '']);
    const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `set-history-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- connection ----------
  const CONN = {
    connecting: ['Connecting…', ''], live: ['Live', 'Overlay is synced'],
    offline: ['Offline', 'Server offline: start the app or start-overlay.bat'], local: ['Local', 'Local mode: this browser only'],
  };
  Sync.onStatus(s => { const c = $('.conn'), [t, tip] = CONN[s] || [s, '']; c.className = 'conn pill ' + s; c.title = tip; $('.conn-text').textContent = t; });
  if (!Sync.serverMode) $('.file-warn').hidden = false;

  // ---------- OBS URLs + preview ----------
  // opened from a phone over Wi-Fi? OBS still needs the PC's own localhost address
  const remote = location.protocol.startsWith('http') && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (remote) document.body.classList.add('remote');
  const urlGame = remote ? `http://localhost:${location.port || 80}/overlay.html` : new URL('overlay.html', location.href).href;
  const urlBreak = urlGame + '?scene=break';
  $('#urlGame').textContent = urlGame;
  $('#urlBreak').textContent = urlBreak;
  $('#urlSoon').textContent = urlGame + '?scene=soon';
  $('#urlBrb').textContent = urlGame + '?scene=brb';
  $('#urlTrans').textContent = urlGame.replace(/overlay\.html$/, 'transition.html');
  $('#urlCasters').textContent = urlGame + '?scene=casters';
  $('#urlPlaycam').textContent = urlGame + '?scene=playcam';
  $('#urlReplay').textContent = urlGame + '?scene=replay';
  $('#urlBracket').textContent = urlGame + '?scene=bracket';
  $('#urlPools').textContent = urlGame + '?scene=pools';
  // screens added in the layout editor (Starting soon, BRB…): one more URL each, while that layout is on stream
  let extraKey = '';
  // OBS canvas size: the panel's size hints follow it (overlays draw on a 1920 × 1080 grid and scale)
  const RES_W = { 720: 1280, 1080: 1920, 1440: 2560, 2160: 3840 };
  let resKey = '';
  function renderRes(s) {
    const h = RES_W[s.res] ? Number(s.res) : 1080, k = h / 1080;
    if (document.activeElement !== $('#resSel')) $('#resSel').value = String(h);
    if (resKey === String(h)) return; resKey = String(h);
    const p = v => Math.round(v * k);
    $$('.px-src').forEach(n => { n.textContent = RES_W[h] + ' × ' + h; });
    $$('.px-campos').forEach(n => { n.textContent = p(352) + ', ' + p(214); });
    $$('.px-camsz').forEach(n => { n.textContent = p(1216) + ' × ' + p(684); });
  }
  $('#resSel').addEventListener('change', e => update({ res: Number(e.target.value) }));
  const STD_URL_ROWS = { game: 'urlGame', break: 'urlBreak', casters: 'urlCasters', playcam: 'urlPlaycam', replay: 'urlReplay', bracket: 'urlBracket', pools: 'urlPools' };
  function renderStdUrls(s) {
    const L = s.style === 'custom' && s.customLayout ? s.customLayout : null;
    for (const [k, id] of Object.entries(STD_URL_ROWS)) {
      const row = $('#' + id) && $('#' + id).parentElement; if (!row) continue;
      const sp = row.querySelector('span');
      if (!sp.dataset.def) sp.dataset.def = sp.textContent;
      const nm = L && L.names && typeof L.names[k] === 'string' && L.names[k].trim();
      sp.textContent = nm || sp.dataset.def;
      row.classList.toggle('layout-off', !!(L && Array.isArray(L.off) && L.off.includes(k)));
    }
  }
  function renderExtraUrls(s) {
    renderStdUrls(s);
    const box = $('#urlExtra'); if (!box) return;
    const list = s.style === 'custom' && s.customLayout && Array.isArray(s.customLayout.extra) ? s.customLayout.extra : [];
    const key = list.map(x => x.id + ':' + x.name).join('|');
    if (key === extraKey) return; extraKey = key;
    box.innerHTML = '';
    for (const x of list) {
      const row = document.createElement('div');
      const sp = document.createElement('span'); sp.textContent = x.name;
      const code = document.createElement('code'); code.textContent = urlGame + '?scene=custom&screen=' + x.id;
      const btn = document.createElement('button'); btn.className = 'copy'; btn.type = 'button'; btn.textContent = 'Copy';
      btn.addEventListener('click', async () => { try { await navigator.clipboard.writeText(code.textContent); toast('Copied: ' + code.textContent); } catch { toast('Copy failed: select the text manually'); } });
      row.append(sp, code, btn); box.append(row);
    }
  }
  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const text = $('#' + b.dataset.copy).textContent;
    try { await navigator.clipboard.writeText(text); toast('Copied: ' + text); }
    catch { toast('Copy failed: select the text manually'); }
  }));
  const hasRef = () => !!Games.byId(Sync.state.game).ref || !!(Sync.state.style === 'custom' && Sync.state.customLayout && Sync.state.customLayout.ref && Sync.state.customLayout.ref !== 'none');
  let previewScene = 'game';
  function setPreview(scene) {
    previewScene = scene;
    $$('#previewSeg button').forEach(b => b.classList.toggle('on', b.dataset.scene === scene));
    $('#previewFrame').src = `overlay.html?scene=${scene}&preview=1${$('#refBg').checked && hasRef() ? '&bg=ref' : ''}${/[?&]snap=1/.test(location.search) ? '&snap=1' : ''}`;
  }
  $('#refBg').addEventListener('change', () => setPreview(previewScene));
  if (/Electron/.test(navigator.userAgent)) document.body.classList.add('app');
  $$('#previewSeg button').forEach(b => b.addEventListener('click', () => setPreview(b.dataset.scene)));
  setPreview('game');

  // ---------- name history ----------
  const HIST = 'sf6ov:history';
  let hist = { names: [], teams: [] };
  try { hist = { ...hist, ...JSON.parse(localStorage.getItem(HIST) || '{}') }; } catch { }
  function remember(kind, v) {
    v = (v || '').trim(); if (!v) return;
    hist[kind] = [v, ...hist[kind].filter(x => x.toLowerCase() !== v.toLowerCase())].slice(0, 200);
    localStorage.setItem(HIST, JSON.stringify(hist));
    fillHistory();
  }
  function fillHistory() {
    const names = [...new Set([...Object.values(typeof profiles === 'object' ? profiles : {}).map(x => x.name), ...hist.names])];
    $('#nameHistory').innerHTML = names.map(n => `<option value="${n.replace(/"/g, '&quot;')}">`).join('');
    $('#teamHistory').innerHTML = hist.teams.map(n => `<option value="${n.replace(/"/g, '&quot;')}">`).join('');
  }


  // ---------- saved player profiles ----------
  const PROF = 'sf6ov:profiles';
  const PROFILE_FIELDS = ['name', 'team', 'pronouns', 'country', 'teamLogo', 'photo', 'char'];
  let profiles = {};
  try { profiles = JSON.parse(localStorage.getItem(PROF) || '{}') || {}; } catch { profiles = {}; }
  const isDefaultName = n => !n || /^PLAYER [12]$/i.test(n.trim());
  function saveProfiles() { localStorage.setItem(PROF, JSON.stringify(profiles)); renderProfiles(); fillHistory(); }
  function learnProfiles(s) { // remember whoever is on screen
    let changed = false;
    for (const p of ['p1', 'p2']) {
      const d = s[p]; if (isDefaultName(d.name)) continue;
      const key = d.name.trim().toLowerCase();
      const next = Object.fromEntries(PROFILE_FIELDS.map(f => [f, f === 'name' ? d.name.trim() : (d[f] || '')]));
      if (JSON.stringify(profiles[key]) !== JSON.stringify(next)) { profiles[key] = next; changed = true; }
    }
    if (changed) saveProfiles();
  }
  function loadProfile(p, prof, quiet) {
    for (const f of PROFILE_FIELDS) { dirty.delete(`${p}.${f}`); const i = $(`input[data-k="${p}.${f}"]`); if (i) i.classList.remove('dirty'); }
    $('#applyBar').classList.toggle('show', dirty.size > 0);
    update({ [p]: Object.fromEntries(PROFILE_FIELDS.map(f => [f, prof[f] || ''])) });
    if (!quiet) toast(`${prof.name} → ${p.toUpperCase()}`);
  }
  function renderProfiles() {
    const q = ($('#profileSearch')?.value || '').trim().toLowerCase();
    const list = Object.values(profiles).filter(x => !q || x.name.toLowerCase().includes(q) || (x.team || '').toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name)).slice(0, 100);
    const el = $('#profileList'); if (!el) return;
    el.innerHTML = '';
    for (const prof of list) {
      const row = document.createElement('div'); row.className = 'prow';
      const flag = document.createElement('img'); flag.className = 'pflag'; flag.alt = '';
      if (prof.country) flag.src = `https://flagcdn.com/${prof.country}.svg`;
      const info = document.createElement('div'); info.className = 'pinfo';
      const b = document.createElement('b'); b.textContent = prof.name; info.append(b);
      if (prof.team) { const t = document.createElement('span'); t.textContent = prof.team; info.append(t); }
      const mkBtn = (cls, txt, fn) => { const x = document.createElement('button'); x.className = cls; x.textContent = txt; x.addEventListener('click', fn); return x; };
      const ph = document.createElement('img'); ph.className = 'pphoto'; ph.alt = '';
      if (prof.photo) ph.src = prof.photo;
      info.title = 'Edit player'; info.addEventListener('click', () => openEditor(prof));
      row.append(ph, flag, info,
        mkBtn('to1', '→ P1', () => loadProfile('p1', prof)),
        mkBtn('to2', '→ P2', () => loadProfile('p2', prof)),
        mkBtn('del', '✕', () => { if (confirm(`Delete saved player "${prof.name}"?`)) { delete profiles[prof.name.toLowerCase()]; saveProfiles(); } }));
      el.append(row);
    }
  }
  $('#profileSearch').addEventListener('input', renderProfiles);

  // ---------- player editor (add / edit without putting them on screen) ----------
  const pe = { key: null, teamLogo: '', photo: '' };
  const peThumbs = () => {
    for (const [id, u] of [['#peLogoThumb', pe.teamLogo], ['#pePhotoThumb', pe.photo]]) {
      const img = $(id); if (u) img.src = u; else img.removeAttribute('src');
    }
  };
  function openEditor(prof) {
    pe.key = prof ? prof.name.trim().toLowerCase() : null;
    pe.teamLogo = prof?.teamLogo || ''; pe.photo = prof?.photo || '';
    $('#peTitle').textContent = prof ? `Edit ${prof.name}` : 'New player';
    $('#peName').value = prof?.name || ''; $('#peTeam').value = prof?.team || ''; $('#pePronouns').value = prof?.pronouns || '';
    const c = prof?.country && byCode.get(prof.country);
    $('#peCountry').value = c ? label(c) : (prof?.country || '');
    $('#peDelete').hidden = !prof;
    peThumbs();
    const box = $('#profileEdit'); box.hidden = false;
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    $('#peName').focus();
  }
  function closeEditor() { $('#profileEdit').hidden = true; pe.key = null; }
  for (const [file, field, slot] of [['#peLogoFile', 'teamLogo', 'rosterteam'], ['#pePhotoFile', 'photo', 'rosterphoto']]) {
    $(file).addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f || !f.type.startsWith('image/')) return toast('That is not an image file');
      try { pe[field] = await Sync.upload(f, slot); peThumbs(); } catch (err) { toast('Upload failed: ' + err.message); }
    });
  }
  $('#peLogoClear').addEventListener('click', () => { pe.teamLogo = ''; peThumbs(); });
  $('#pePhotoClear').addEventListener('click', () => { pe.photo = ''; peThumbs(); });
  function saveEditor(side) {
    const name = $('#peName').value.trim();
    if (!name) { toast('Type a name first'); $('#peName').focus(); return; }
    const key = name.toLowerCase();
    if (key !== pe.key && profiles[key] && !confirm(`"${profiles[key].name}" is already saved. Replace them?`)) return;
    const cv = $('#peCountry').value.trim();
    const prof = { name, team: $('#peTeam').value.trim(), pronouns: $('#pePronouns').value.trim(),
      country: cv ? (countryCode(cv) || '') : '', teamLogo: pe.teamLogo, photo: pe.photo, char: (profiles[pe.key] || {}).char || '' };
    if (cv && !prof.country) { toast('Pick a country from the list'); $('#peCountry').focus(); return; }
    const oldKey = pe.key;
    if (oldKey && oldKey !== key) delete profiles[oldKey];
    profiles[key] = Object.fromEntries(PROFILE_FIELDS.map(f => [f, prof[f] || '']));
    if (prof.team) remember('teams', prof.team);
    // if this player is on screen right now, update the overlay too
    for (const p of ['p1', 'p2']) {
      const cur = String(st[p].name || '').trim().toLowerCase();
      if (p !== side && (cur === oldKey || cur === key)) loadProfile(p, profiles[key], true);
    }
    saveProfiles();
    closeEditor();
    if (side) loadProfile(side, profiles[key]); else toast(`Saved ${name}`);
  }
  $('#peSave').addEventListener('click', () => saveEditor());
  $('#peSave1').addEventListener('click', () => saveEditor('p1'));
  $('#peSave2').addEventListener('click', () => saveEditor('p2'));
  $('#peCancel').addEventListener('click', closeEditor);
  $('#peDelete').addEventListener('click', () => {
    if (!pe.key || !confirm(`Delete saved player "${profiles[pe.key]?.name || pe.key}"?`)) return;
    delete profiles[pe.key]; saveProfiles(); closeEditor();
  });
  $('#profileEdit').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); saveEditor(); }
    if (e.key === 'Escape') closeEditor();
  });
  $('#importProfiles').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const arr = JSON.parse(await f.text());
      let n = 0;
      for (const x of Array.isArray(arr) ? arr : Object.values(arr)) {
        if (!x || typeof x.name !== 'string' || !x.name.trim()) continue;
        profiles[x.name.trim().toLowerCase()] = Object.fromEntries(PROFILE_FIELDS.map(k => [k, String(x[k] || '').trim()]));
        n++;
      }
      saveProfiles(); toast(`Imported ${n} players`);
    } catch { toast('That file is not a player list'); }
  });

  // ---------- buffered text fields ----------
  const textInputs = $$('input[data-k]:not([data-live]):not([type=checkbox])');
  function markDirty(inp) {
    const k = inp.dataset.k, cur = get(st, k) ?? '';
    if (inp.value !== String(cur)) dirty.set(k, inp.value); else dirty.delete(k);
    inp.classList.toggle('dirty', dirty.has(k));
    $('#applyBar').classList.toggle('show', dirty.size > 0);
  }
  function apply() {
    if (!dirty.size) return;
    let patch = {};
    for (const [k, v] of dirty) {
      patch = Sync.merge(patch, patchOf(k, v));
      if (/^p[12]\.name$/.test(k)) remember('names', v);
      if (/^p[12]\.team$/.test(k)) remember('teams', v);
    }
    // new name typed: fill team / pronouns / country / logo from the saved profile,
    // or clear the previous player's details if it is someone new
    for (const p of ['p1', 'p2']) {
      const nm = patch[p]?.name;
      if (nm == null || nm.trim().toLowerCase() === String(st[p].name).trim().toLowerCase()) continue;
      const prof = profiles[nm.trim().toLowerCase()];
      for (const f of PROFILE_FIELDS) {
        if (f === 'name' || dirty.has(`${p}.${f}`)) continue;
        patch[p][f] = prof ? (prof[f] ?? '') : '';
      }
      if (prof) toast(`Loaded saved player: ${prof.name}`);
    }
    // two commentator boxes -> the one line the overlays show ("A & B")
    if ('caster1' in patch || 'caster2' in patch) {
      const c = ['caster1', 'caster2'].map(k => String(patch[k] ?? st[k] ?? '').trim());
      patch.casters = c.filter(Boolean).join(' & ');
    }
    dirty.clear();
    textInputs.forEach(i => i.classList.remove('dirty'));
    $('#applyBar').classList.remove('show');
    update(patch);
  }
  function revert() {
    dirty.clear();
    textInputs.forEach(i => { i.classList.remove('dirty'); i.value = get(st, i.dataset.k) ?? ''; });
    $('#applyBar').classList.remove('show');
  }
  textInputs.forEach(inp => {
    inp.addEventListener('input', () => markDirty(inp));
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); apply(); inp.blur(); }
      if (e.key === 'Escape') { revert(); inp.blur(); }
    });
  });

  // ---------- live fields (sliders, colours, switches) ----------
  const pending = {}; let raf = 0;
  function liveUpdate(k, v) {
    Object.assign(pending, { [k]: v });
    if (!raf) raf = requestAnimationFrame(() => {
      raf = 0; let patch = {};
      for (const [kk, vv] of Object.entries(pending)) patch = Sync.merge(patch, patchOf(kk, vv));
      for (const kk of Object.keys(pending)) delete pending[kk];
      update(patch);
    });
  }
  $$('input[data-k][data-live]').forEach(inp => {
    const k = inp.dataset.k;
    if (inp.type === 'checkbox') inp.addEventListener('change', () => update(patchOf(k, inp.checked)));
    else inp.addEventListener('input', () => liveUpdate(k, inp.dataset.num != null ? Number(inp.value) : inp.value));
  });

  // ---------- actions ----------
  const firstTo = () => (Number(st.bestOf) > 0 ? Math.ceil(Number(st.bestOf) / 2) : 99);
  function addScore(p, d) {
    const cur = Number(st[p].score) || 0, cap = firstTo();
    if (d > 0 && cur >= cap) return toast(`${st[p].name} already has ${cap} (BO${st.bestOf})`);
    if (d < 0 && cur <= 0) return;
    Sync.add(`${p}.score`, d, 0, cap);
  }
  function nextSet() {
    apply();
    const s1 = Number(st.p1.score) || 0, s2 = Number(st.p2.score) || 0;
    // an unfinished set asks first; a finished one goes straight on
    if ((s1 || s2) && Math.max(s1, s2) < firstTo() && !confirmed('next', 'Next set')) return;
    if (s1 || s2) recordSet(JSON.parse(JSON.stringify(st)));
    const gf = /GRAND/i.test(st.round);
    update({ p1: { score: 0, ...(gf ? {} : { tag: '' }) }, p2: { score: 0, ...(gf ? {} : { tag: '' }) } });
    toast('Ready for the next set');
    window.SF6Actions.highlightsNextSet && window.SF6Actions.highlightsNextSet();
  }
  function swap() {
    apply();
    update({ p1: { ...st.p2 }, p2: { ...st.p1 } });
    toast('Sides swapped');
  }
  function resetScores() {
    if ((Number(st.p1.score) || Number(st.p2.score)) && !confirmed('reset', 'Reset')) return;
    update({ p1: { score: 0 }, p2: { score: 0 } }); toast('Scores reset'); }
  function toggle(k) {
    update(patchOf(k, !get(st, k)));
  }

  const ACTIONS = {
    apply, revert, swap, resetScores, nextSet,
    newProfile: () => openEditor(null),
    exportProfiles: () => {
      const blob = new Blob([JSON.stringify(Object.values(profiles), null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sf6-players.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    intro: () => { update({ cmd: { name: 'intro', id: Date.now() } }); toast('Replaying intro'); },
    clearLogo: () => update({ logo: '' }),
    histCsv: () => (history.length ? exportHistory() : toast('No sets yet')),
    histClear: async () => {
      if (!history.length || !confirm(`Delete all ${history.length} saved sets?`)) return;
      try { const r = await fetch('/api/history', { method: 'DELETE' }); if (r.ok) history = await r.json(); } catch { }
      renderHistory();
    },
    resetAll: () => { if (confirm('Reset every field, color and layout setting to defaults?')) { Sync.reset(); toast('Everything reset'); } },
  };
  $$('[data-act]').forEach(b => b.addEventListener('click', () => ACTIONS[b.dataset.act]?.()));
  $$('[data-score]').forEach(b => b.addEventListener('click', () => { const [p, d] = b.dataset.score.split(':'); addScore(p, Number(d)); }));
  $$('[data-toggle]').forEach(b => b.addEventListener('click', () => toggle(b.dataset.toggle)));
  $$('[data-wl]').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (b) update({ [seg.dataset.wl]: { tag: b.dataset.v } });
  }));
  // ---------- custom layouts (made in the layout editor, editor.html) ----------
  let layoutList = [];
  async function loadLayouts() {
    try { const r = await fetch('/api/layouts', { cache: 'no-store' }); if (r.ok) layoutList = await r.json(); } catch { }
    renderLayoutPick();
  }
  function renderLayoutPick() {
    const s = $('#layoutPick'); if (!s) return;
    s.innerHTML = '';
    if (!layoutList.length) { s.innerHTML = '<option value="">No layouts yet: open the editor</option>'; s.disabled = true; return; }
    s.disabled = false;
    if (st.style !== 'custom') { const o = document.createElement('option'); o.value = ''; o.textContent = 'Pick a layout…'; s.append(o); }
    for (const L of layoutList) { const o = document.createElement('option'); o.value = L.id; o.textContent = L.name; s.append(o); }
    s.value = st.style === 'custom' && st.customLayout ? st.customLayout.id : '';
  }
  function useLayout(id) {
    const L = layoutList.find(x => x.id === id);
    if (L) { update({ style: 'custom', customLayout: L }); toast('Layout on stream: ' + L.name); }
  }
  function openLayoutEditor() {
    const id = st.style === 'custom' && st.customLayout ? st.customLayout.id : '';
    window.open('editor.html' + (id ? '?id=' + encodeURIComponent(id) : ''), 'slm-editor');
  }
  $('#layoutPick').addEventListener('change', e => { if (e.target.value) useLayout(e.target.value); });
  $('#layoutPick').addEventListener('focus', loadLayouts);
  $('#openEditor').addEventListener('click', openLayoutEditor);
  addEventListener('focus', loadLayouts); // back from the editor window
  loadLayouts();

  $('#styleSeg').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || (st.style || 'neon') === b.dataset.v) return;
    if (b.dataset.v === 'custom') {
      await loadLayouts();
      const last = st.customLayout && layoutList.find(x => x.id === st.customLayout.id);
      if (last || layoutList.length) useLayout((last || layoutList[layoutList.length - 1]).id);
      else { toast('Make your first layout in the editor'); openLayoutEditor(); }
      return;
    }
    const [p1, p2, accent] = STYLE_PALETTE[b.dataset.v];
    update({ style: b.dataset.v, theme: { p1, p2, accent } });
  });
  $('#boSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) update({ bestOf: Number(b.dataset.v) }); });

  // chips
  function chips(el, list, key, extra) {
    el.innerHTML = '';
    for (const v of list) {
      const b = document.createElement('button'); b.textContent = v; b.dataset.v = v.toUpperCase();
      b.addEventListener('click', () => {
        dirty.delete(key); const inp = $(`input[data-k="${key}"]`); inp.classList.remove('dirty');
        $('#applyBar').classList.toggle('show', dirty.size > 0);
        update(Sync.merge({ [key]: v.toUpperCase() }, extra ? extra(v) : {}));
      });
      el.append(b);
    }
  }
  chips($('#roundChips'), ROUNDS, 'round', v => {
    if (v === 'Grand Finals' && !st.p1.tag && !st.p2.tag) return { p1: { tag: 'W' }, p2: { tag: 'L' } };
    if (v === 'Grand Finals Reset') return { p1: { tag: 'L' }, p2: { tag: 'L' } };
    if (!v.startsWith('Grand')) return { p1: { tag: '' }, p2: { tag: '' } };
    return {};
  });
  chips($('#statusChips'), STATUSES, 'status');

  // themes
  for (const [name, p1, p2, acc] of THEMES) {
    const b = document.createElement('button');
    b.innerHTML = `<span class="sw"><i style="background:${p1}"></i><i style="background:${p2}"></i><i style="background:${acc}"></i></span>${name}`;
    b.addEventListener('click', () => update({ theme: { p1, p2, accent: acc } }));
    $('#themes').append(b);
  }

  // logo upload
  async function uploadLogo(file) {
    if (!file || !file.type.startsWith('image/')) return toast('That is not an image file');
    try { const url = await Sync.upload(file); update({ logo: url }); toast('Logo updated'); }
    catch (e) { toast('Upload failed: ' + e.message); }
  }
  $('#logoFile').addEventListener('change', e => { uploadLogo(e.target.files[0]); e.target.value = ''; });
  const drop = $('#logoDrop');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); uploadLogo(e.dataTransfer.files[0]); });

  // countries
  const byCode = new Map(COUNTRIES.map(c => [c.code, c]));
  const label = c => `${c.name} (${c.code.toUpperCase()})`;
  $('#countryList').innerHTML = COUNTRIES.map(c => `<option value="${label(c)}">`).join('');
  function parseCountry(v) {
    v = v.trim(); if (!v) return '';
    const m = /\(([a-z-]+)\)\s*$/i.exec(v);
    if (m && byCode.has(m[1].toLowerCase())) return m[1].toLowerCase();
    const lc = v.toLowerCase();
    if (byCode.has(lc)) return lc;
    const hit = COUNTRIES.find(c => c.name.toLowerCase() === lc) || COUNTRIES.find(c => c.name.toLowerCase().startsWith(lc));
    return hit ? hit.code : null;
  }
  $$('[data-country]').forEach(inp => {
    const commit = () => {
      const code = parseCountry(inp.value);
      if (code === null) { toast('Country not found'); inp.value = byCode.has(st[inp.dataset.country].country) ? label(byCode.get(st[inp.dataset.country].country)) : ''; return; }
      inp.value = code ? label(byCode.get(code)) : '';
      if (code !== st[inp.dataset.country].country) update({ [inp.dataset.country]: { country: code } });
    };
    inp.addEventListener('change', commit);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); } });
  });

  // team logos
  $$('[data-tl-file]').forEach(inp => inp.addEventListener('change', async () => {
    const p = inp.dataset.tlFile, file = inp.files[0]; inp.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try { const url = await Sync.upload(file, p + 'team'); update({ [p]: { teamLogo: url } }); toast('Team logo updated'); }
    catch (e) { toast('Upload failed: ' + e.message); }
  }));
  $$('[data-tl-clear]').forEach(b => b.addEventListener('click', () => update({ [b.dataset.tlClear]: { teamLogo: '' } })));
  // player photos (break screen portrait frames)
  $$('[data-ph-file]').forEach(inp => inp.addEventListener('change', async () => {
    const p = inp.dataset.phFile, file = inp.files[0]; inp.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try { const url = await Sync.upload(file, p + 'photo'); update({ [p]: { photo: url } }); toast('Photo updated'); }
    catch (e) { toast('Upload failed: ' + e.message); }
  }));
  $$('[data-ph-clear]').forEach(b => b.addEventListener('click', () => update({ [b.dataset.phClear]: { photo: '' } })));

  // ---------- shortcuts ----------
  // every action with a shortcut (hotkeys.js); the app's global keys call run(id) too
  function run(id) {
    const A = window.SF6Actions;
    const m = /^scene(\d)$/.exec(id);
    if (m) return A.scene && A.scene(Number(m[1]));
    switch (id) {
      case 'p1up': return addScore('p1', 1);
      case 'p1down': return addScore('p1', -1);
      case 'p2up': return addScore('p2', 1);
      case 'p2down': return addScore('p2', -1);
      case 'swap': return swap();
      case 'reset': return resetScores();
      case 'next': return nextSet();
      case 'board': return toggle('board.show');
      case 'replay': return A.replay && A.replay();
      case 'hlSave': return A.saveHighlight && A.saveHighlight();
      case 'hlPlay': return A.playHighlights && A.playHighlights();
      case 'transition': return A.transition && A.transition();
    }
  }
  // in-app keys: Settings → Shortcuts can change them (the desktop app keeps them)
  let appKeys = {};
  function setAppKeys(map) { appKeys = {}; for (const [id, k] of Object.entries(map || {})) if (k) appKeys[k] = id; }
  setAppKeys(SLMHotkeys.defaults().app);
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest('input, textarea, select') || document.body.classList.contains('hk-recording')) return;
    const code = e.code.replace(/^Numpad(\d)$/, 'Digit$1'); // number pad works like the number row
    const id = appKeys[(e.shiftKey ? 'Shift+' : '') + code] || appKeys[(e.shiftKey ? 'Shift+' : '') + e.code];
    if (!id) return;
    e.preventDefault();
    run(id);
  });

  // ---------- render state into the panel ----------
  const OUT = {
  };
  let prevScores = {};
  let castersSplit = false;
  function render(s) {
    st = s;
    // saved before there were two boxes: split "A & B" into them once
    if (!castersSplit && s.casters && !s.caster1 && !s.caster2) {
      castersSplit = true;
      const [a = '', ...b] = String(s.casters).split(/\s*(?:&|\+|,|\/|\band\b)\s*/i).filter(Boolean);
      update({ caster1: a, caster2: b.join(' & ') });
    }
    learnProfiles(s);
    const ds = document.documentElement.style;
    ds.setProperty('--p1', s.theme.p1); ds.setProperty('--p2', s.theme.p2); ds.setProperty('--accent', s.theme.accent);

    textInputs.forEach(i => { if (!dirty.has(i.dataset.k) && document.activeElement !== i) i.value = get(s, i.dataset.k) ?? ''; });
    $$('input[data-k][data-live]').forEach(i => {
      const v = get(s, i.dataset.k);
      if (i.type === 'checkbox') i.checked = !!v;
      else if (document.activeElement !== i) i.value = v ?? '';
    });
    $$('output[data-out]').forEach(o => { const k = o.dataset.out; o.textContent = OUT[k] ? OUT[k](get(s, k)) : get(s, k); });
    { const c = s.chatmsg || {}, cs = $('#cmSecs'); if (cs && document.activeElement !== cs) cs.value = String(c.secs || 12); }
    { const m = s.music || {}, np = $('#npNow'); if (np) np.textContent = !m.on ? '' : m.playing ? '♪ ' + m.artist + ' – ' + m.title : m.running ? 'Paused' : m.running === false ? "Spotify isn't open" : ''; }

    for (const p of ['p1', 'p2']) {
      const el = $('#' + p + 'Score');
      el.textContent = s[p].score;
      if (prevScores[p] !== undefined && prevScores[p] !== s[p].score) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
      prevScores[p] = s[p].score;
      const n = p.slice(1);
      $('#dkName' + n).textContent = s[p].name || (n === '1' ? 'Player 1' : 'Player 2');
      $('#dkTag' + n).textContent = s[p].tag ? `[${s[p].tag}]` : '';
      $$(`[data-wl="${p}"] button`).forEach(b => b.classList.toggle('on', b.dataset.v === (s[p].tag || '')));
    }
    $('#dkRound').textContent = [s.round, Number(s.bestOf) ? 'BO' + s.bestOf : ''].filter(Boolean).join(' · ');
    $$('#styleSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === (s.style || 'neon')));
    $('.custom-row').hidden = s.style !== 'custom';
    renderRes(s); // layout picker + editor button: only with the Custom style
    renderExtraUrls(s);
    if ($('#layoutPick') && document.activeElement !== $('#layoutPick')) {
      // a layout made or renamed in the editor: fetch the list again
      const cl = s.style === 'custom' && s.customLayout;
      if (cl && !layoutList.some(x => x.id === cl.id && x.name === cl.name)) loadLayouts(); else renderLayoutPick();
    }
    $$('#boSeg button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === Number(s.bestOf)));
    $$('[data-toggle]').forEach(b => b.classList.toggle('on', !!get(s, b.dataset.toggle)));
    $$('#roundChips button').forEach(b => b.classList.toggle('on', b.dataset.v === String(s.round).toUpperCase()));
    $$('#statusChips button').forEach(b => b.classList.toggle('on', b.dataset.v === String(s.status).toUpperCase()));

    $$('[data-country]').forEach(inp => {
      if (document.activeElement === inp) return;
      const c = byCode.get(s[inp.dataset.country].country);
      inp.value = c ? label(c) : '';
    });
    $$('[data-ph-thumb]').forEach(img => {
      const u = s[img.dataset.phThumb].photo;
      if (u) { if (img.getAttribute('src') !== u) img.src = u; } else img.removeAttribute('src');
    });
    $$('[data-tl-thumb]').forEach(img => {
      const u = s[img.dataset.tlThumb].teamLogo;
      if (u) { if (img.getAttribute('src') !== u) img.src = u; } else img.removeAttribute('src');
    });
    const thumb = $('#logoThumb');
    if (s.logo) { if (thumb.getAttribute('src') !== s.logo) thumb.src = s.logo; } else thumb.removeAttribute('src');

  }
  // ---------- phone remote (settings only from the PC) ----------
  async function phoneApi(body) {
    const r = await fetch('/api/phone', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
    return r.json();
  }
  function renderPhone(info) {
    $('#phoneOn').checked = info.on;
    $('#phoneInfo').hidden = !info.on;
    $('#phonePin').textContent = info.pin;
    const box = $('#phoneUrls'); box.innerHTML = '';
    for (const u of info.urls.length ? info.urls : ['(no Wi-Fi / network found)']) { const c = document.createElement('code'); c.textContent = u; box.append(c); }
  }
  if (!remote && location.protocol.startsWith('http')) {
    phoneApi().then(renderPhone).catch(() => { $('#phoneCard').hidden = true; });
    $('#phoneOn').addEventListener('change', () => phoneApi({ on: $('#phoneOn').checked }).then(renderPhone).catch(e => toast('Phone access: ' + e.message)));
    $('#phoneNewPin').addEventListener('click', () => phoneApi({ newPin: true }).then(i => { renderPhone(i); toast('New PIN: phones must log in again'); }).catch(e => toast(e.message)));
  } else $('#phoneCard').hidden = true;

  // ---------- tabs (last one remembered) ----------
  function showTab(name) {
    if (!$(`[data-panel="${name}"]`)) name = 'match';
    $$('.tabs [data-tab]').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
    $('.panels').scrollTop = 0;
    // Settings is not remembered: the app reopens (and presets save) on the tab used before it
    if (name === 'event') loadHistory();
    if (name !== 'settings') try { localStorage.setItem('sf6ov:tab', name); } catch { }
  }
  $$('.tabs [data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  showTab(localStorage.getItem('sf6ov:tab') || 'match');

  // used by the desktop app's global hotkeys (work while OBS has focus)
  window.SF6Actions = { addScore, swap, resetScores, nextSet, toggle, showTab, run, setAppKeys, toast, pref, setPref };

  // ---------- event presets ----------
  // what makes up "the event" (not the match): switching a preset never touches players, scores or the bracket
  const PRESET_KEYS = ['event', 'logo', 'caster1', 'caster2', 'casters', 'castersTitle', 'bracketTitle', 'playcamTitle', 'poolsTitle', 'replayTitle',
    'social', 'ticker', 'board', 'brk', 'style', 'customLayout', 'game', 'theme'];
  let presets = [];
  const presetSel = $('#presetSel');
  const presetOf = s => Object.fromEntries(PRESET_KEYS.filter(k => s[k] !== undefined).map(k => [k, JSON.parse(JSON.stringify(s[k]))]));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  async function presetApi(method, body, q = '') {
    const r = await fetch('/api/presets' + q, method === 'GET' ? { cache: 'no-store' } : { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && j.error) || 'Error ' + r.status);
    return j;
  }
  // the preset the stream matches right now (layouts compared by id: editing a layout doesn't "unmatch" it)
  function matching(s) {
    const val = (d, k) => k === 'customLayout' ? (d.style === 'custom' && d.customLayout ? d.customLayout.id : '') : d[k];
    return presets.find(p => Object.keys(p.data).every(k => same(val(s, k), val(p.data, k))));
  }
  function renderPresets() {
    const keep = presetSel.value;
    presetSel.innerHTML = '';
    if (!presets.length) presetSel.append(new Option('No presets yet: save one below', ''));
    for (const p of presets) presetSel.append(new Option(p.name, p.id));
    const m = matching(st);
    presetSel.value = presets.some(p => p.id === keep) ? keep : m ? m.id : (presets[0]?.id || '');
    $('#presetNow').textContent = m ? 'On stream: ' + m.name : presets.length ? 'Not saved in a preset' : '';
    $('#presetNow').classList.toggle('ok', !!m);
    $('#presetDel').hidden = !presets.length;
  }
  async function loadPresets() { try { presets = await presetApi('GET'); } catch { presets = []; } renderPresets(); }
  presetSel.addEventListener('change', () => { const p = presets.find(x => x.id === presetSel.value); if (p) $('#presetName').value = p.name; });
  $('#presetName').addEventListener('keydown', e => { if (e.key === 'Enter') ACTIONS.presetSave(); });
  Object.assign(ACTIONS, {
    presetUse: () => {
      const p = presets.find(x => x.id === presetSel.value); if (!p) return toast('Save a preset first');
      apply();
      const d = JSON.parse(JSON.stringify(p.data));
      // a custom layout: use the layout as it is saved now (it may have been edited since)
      if (d.style === 'custom' && d.customLayout) { const L = layoutList.find(x => x.id === d.customLayout.id); if (L) d.customLayout = L; }
      // replace whole values (theme, layout…) instead of merging them into the old ones
      Sync.update({ ...JSON.parse(JSON.stringify(Sync.state)), ...d }, true);
      toast('Preset on stream: ' + p.name);
    },
    presetSave: async () => {
      const name = $('#presetName').value.trim(); if (!name) { $('#presetName').focus(); return toast('Type a name for the preset'); }
      apply();
      const old = presets.find(x => x.name.toLowerCase() === name.toLowerCase());
      if (old && !confirm(`Update the preset "${old.name}" with the current setup?`)) return;
      const id = old ? old.id : 'p' + Date.now().toString(36);
      try { presets = await presetApi('POST', { id, name: old ? old.name : name, data: presetOf(Sync.state) }); presetSel.value = id; renderPresets(); toast(old ? 'Preset updated: ' + name : 'Preset saved: ' + name); }
      catch (e) { toast(e.message); }
    },
    presetDel: async () => {
      const p = presets.find(x => x.id === presetSel.value); if (!p) return;
      if (!confirm(`Delete the preset "${p.name}"? The stream doesn't change.`)) return;
      try { presets = await presetApi('DELETE', null, '?id=' + encodeURIComponent(p.id)); presetSel.value = ''; $('#presetName').value = ''; renderPresets(); toast('Preset deleted'); }
      catch (e) { toast(e.message); }
    },
  });
  Sync.on(() => renderPresets());
  loadPresets();

  // ---------- start.gg ----------
  const SGG_STATE = { 1: ['Waiting', ''], 2: ['Live', 'live'], 4: ['Ready', ''], 6: ['Called', 'called'], 7: ['Queued', ''] };
  const COUNTRY_ALIAS = {
    'usa': 'us', 'united states of america': 'us', 'uk': 'gb', 'great britain': 'gb', 'korea': 'kr', 'korea, republic of': 'kr',
    'republic of korea': 'kr', 'czech republic': 'cz', 'russian federation': 'ru', 'viet nam': 'vn', 'taiwan, province of china': 'tw',
    'hong kong sar': 'hk', 'türkiye': 'tr', 'turkiye': 'tr', 'the netherlands': 'nl', 'holland': 'nl', 'uae': 'ae',
  };
  function countryCode(v) {
    v = String(v || '').trim().toLowerCase(); if (!v) return '';
    if (byCode.has(v)) return v;
    const m = v.match(/\(([a-z-]+)\)$/); if (m && byCode.has(m[1])) return m[1];
    if (COUNTRY_ALIAS[v]) return COUNTRY_ALIAS[v];
    return COUNTRIES.find(c => c.name.toLowerCase() === v)?.code || '';
  }
  async function sgg(route, body) {
    const r = await fetch('/api/startgg/' + route, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
    return j;
  }
  // start.gg player + any saved profile (keeps your uploaded team logo)
  function sggProfile(p) {
    const saved = profiles[p.name.toLowerCase()] || {};
    return {
      name: p.name, team: p.team || saved.team || '', pronouns: p.pronouns || saved.pronouns || '',
      country: countryCode(p.country) || saved.country || '', teamLogo: saved.teamLogo || '', photo: saved.photo || '', char: saved.char || '',
    };
  }
  let sggSets = [], sggTimer = 0;
  // start.gg and Challonge: either one (or both) connected opens the event tools
  const conn = { sgg: false, user: '', cg: false, more: false };
  const srcName = () => (/^cg:/.test(st.sgg?.eventId || '') ? 'Challonge' : 'start.gg');
  function sggShow(o) {
    Object.assign(conn, o || {});
    const any = conn.sgg || conn.cg;
    $('#sggMain').hidden = !any;
    $('#sggConnect').hidden = (conn.sgg && conn.cg) || (any && !conn.more);
    $('#sggTokBox').hidden = conn.sgg; $('#cgKeyBox').hidden = conn.cg;
    $('#sggOther').hidden = conn.sgg && conn.cg; $('#sggOther').textContent = conn.sgg ? 'Connect Challonge' : 'Connect start.gg';
    $('#sggDisc').hidden = !conn.sgg; $('#cgDisc').hidden = !conn.cg;
    const s = $('#sggStatus');
    s.textContent = !any ? 'Not connected' : [conn.sgg && `start.gg: ${conn.user}`, conn.cg && 'Challonge ✓'].filter(Boolean).join(' · ');
    s.classList.toggle('ok', any);
  }
  function renderSggEvent() {
    const g = st.sgg || {};
    $('#sggEvent').innerHTML = '';
    if (!g.eventId) { $('#sggEvent').textContent = 'No event loaded yet.'; return; }
    const b = document.createElement('b'); b.textContent = g.event;
    $('#sggEvent').append(b, document.createTextNode(` · ${g.tournament}`));
  }
  function renderSggSets() {
    const q = $('#sggFilter').value.trim().toLowerCase();
    const el = $('#sggSets'); el.innerHTML = '';
    const list = sggSets.filter(s => !q || [s.round, s.stream, s.p1.name, s.p2.name, s.p1.team, s.p2.team].join(' ').toLowerCase().includes(q));
    if (!list.length && st.sgg?.eventId) { el.innerHTML = '<div class="obs-hint">No open sets right now. Sets appear here once both players are known.</div>'; return; }
    for (const s of list) {
      const row = document.createElement('div'); row.className = 'prow';
      const info = document.createElement('div'); info.className = 'pinfo';
      const rnd = document.createElement('span'); rnd.className = 'rnd';
      rnd.textContent = [s.round, s.identifier && `Set ${s.identifier}`, s.bestOf && `BO${s.bestOf}`].filter(Boolean).join(' · ');
      const [lbl, cls] = SGG_STATE[s.state] || ['', ''];
      if (lbl) { const bd = document.createElement('span'); bd.className = 'badge ' + cls; bd.textContent = lbl; rnd.append(bd); }
      if (s.stream) { const bd = document.createElement('span'); bd.className = 'badge'; bd.textContent = '📺 ' + s.stream; rnd.append(bd); }
      const vs = document.createElement('div'); vs.className = 'vs-line';
      const i = document.createElement('i'); i.textContent = 'vs';
      vs.append(document.createTextNode(s.p1.name), i, document.createTextNode(s.p2.name));
      info.append(rnd, vs);
      const mkBtn = (cls2, txt, fn) => { const x = document.createElement('button'); x.className = cls2; x.textContent = txt; x.addEventListener('click', fn); return x; };
      row.append(info, mkBtn('ld', 'Load', () => sggLoadSet(s)), mkBtn('', 'After that', () => { update({ ondeck: `${s.p1.name} vs ${s.p2.name}` }); toast('After that updated'); }));
      el.append(row);
    }
  }
  function sggLoadSet(s) {
    apply();
    const round = s.round.toUpperCase();
    const gfReset = /GRAND FINAL RESET/.test(round), gf = /GRAND FINAL/.test(round) && !gfReset;
    // in Grand Finals start.gg lists the winners-side player first
    const tags = gfReset ? ['L', 'L'] : gf ? ['W', 'L'] : ['', ''];
    for (const f of PROFILE_FIELDS) for (const p of ['p1', 'p2']) { dirty.delete(`${p}.${f}`); const inp = $(`input[data-k="${p}.${f}"]`); if (inp) inp.classList.remove('dirty'); }
    dirty.delete('round'); $('#applyBar').classList.toggle('show', dirty.size > 0);
    update({
      p1: { ...sggProfile(s.p1), score: 0, tag: tags[0] }, p2: { ...sggProfile(s.p2), score: 0, tag: tags[1] },
      round, ...([1, 3, 5, 7].includes(s.bestOf) ? { bestOf: s.bestOf } : {}),
    });
    toast(`Loaded: ${s.p1.name} vs ${s.p2.name}`);
  }
  async function sggRefresh(quiet) {
    const id = st.sgg?.eventId; if (!id) return;
    try { sggSets = await sgg('sets?eventId=' + encodeURIComponent(id)); renderSggSets(); if (!quiet) toast(`${sggSets.length} open sets`); }
    catch (e) { if (!quiet) toast(srcName() + ': ' + e.message); }
  }
  function sggChooseEvent(data, ev) {
    update({ sgg: { eventId: ev.id, event: ev.name, tournament: data.tournament, logo: data.logo || '' } });
    $('#sggEvents').innerHTML = '';
    setTimeout(() => { renderSggEvent(); sggRefresh(); }, 50);
  }
  Object.assign(ACTIONS, {
    sggConnect: async () => {
      const t = $('#sggToken').value.trim(); if (!t) return toast('Paste your token first');
      try { const r = await sgg('token', { token: t }); $('#sggToken').value = ''; sggShow({ sgg: true, user: r.user, more: false }); toast('start.gg connected'); renderSggEvent(); sggRefresh(true); }
      catch (e) { toast(e.message); }
    },
    sggDisconnect: async () => {
      if (!confirm('Disconnect start.gg and forget the token on this PC?')) return;
      await sgg('token', { token: '' }).catch(() => { }); sggShow({ sgg: false }); if (srcName() === 'start.gg') { sggSets = []; renderSggSets(); }
    },
    cgConnect: async () => {
      const k = $('#cgKey').value.trim(); if (!k) return toast('Paste your Challonge API key first');
      try { await sgg('challonge-key', { key: k }); $('#cgKey').value = ''; sggShow({ cg: true, more: false }); toast('Challonge connected: paste a challonge.com link and Load'); renderSggEvent(); sggRefresh(true); }
      catch (e) { toast(e.message); }
    },
    cgDisconnect: async () => {
      if (!confirm('Disconnect Challonge and forget the API key on this PC?')) return;
      await sgg('challonge-key', { key: '' }).catch(() => { }); sggShow({ cg: false }); if (srcName() === 'Challonge') { sggSets = []; renderSggSets(); }
    },
    sggOther: () => { sggShow({ more: !conn.more }); },
    sggLookup: async () => {
      try {
        const data = await sgg('lookup', { url: $('#sggUrl').value, game: Sync.state.game || 'sf6' });
        if (data.event) return sggChooseEvent(data, data.event);
        const box = $('#sggEvents'); box.innerHTML = '';
        if (!data.events.length) return toast('That tournament has no events');
        toast('Pick the event');
        for (const ev of data.events) {
          const b = document.createElement('button'); b.textContent = ev.game ? `${ev.name} (${ev.game})` : ev.name;
          b.addEventListener('click', () => sggChooseEvent(data, ev)); box.append(b);
        }
      } catch (e) { toast(e.message); }
    },
    sggRefresh: () => sggRefresh(false),
    sggImport: async () => {
      if (!st.sgg?.eventId) return toast('Load an event first');
      toast('Importing players…');
      try {
        const list = await sgg('entrants?eventId=' + encodeURIComponent(st.sgg.eventId));
        for (const p of list) profiles[p.name.toLowerCase()] = sggProfile(p);
        saveProfiles(); toast(`Imported ${list.length} players into Saved players`);
      } catch (e) { toast(srcName() + ': ' + e.message); }
    },
    sggBrand: () => {
      if (!st.sgg?.tournament) return toast('Load an event first');
      update({ event: st.sgg.tournament.toUpperCase(), ...(st.sgg.logo ? { logo: st.sgg.logo } : {}) });
      toast('Tournament name and logo applied');
    },
  });
  $('#sggFilter').addEventListener('input', renderSggSets);
  $('#sggUrl').addEventListener('keydown', e => { if (e.key === 'Enter') ACTIONS.sggLookup(); });
  $('#sggToken').addEventListener('keydown', e => { if (e.key === 'Enter') ACTIONS.sggConnect(); });
  $('#cgKey').addEventListener('keydown', e => { if (e.key === 'Enter') ACTIONS.cgConnect(); });
  if (Sync.serverMode) {
    sgg('status').then(r => { const cg = !!(r.challonge && r.challonge.connected); sggShow({ sgg: !!r.connected, user: r.user, cg }); renderSggEvent(); if (r.connected || cg) sggRefresh(true); })
      .catch(() => sggShow({ sgg: false, cg: false }));
    sggTimer = setInterval(() => { if (!$('#sggMain').hidden && !document.hidden) sggRefresh(true); }, 30000);
  } else {
    $('#sggStatus').textContent = 'Needs the desktop app';
  }

  // chat on stream (Event tab)
  $('#cmSecs').addEventListener('change', e => update({ chatmsg: { secs: Number(e.target.value) || 12 } }));
  $('#cmHide').addEventListener('click', () => update({ chatmsg: { until: 0 } }));
  // ---------- game ----------
  const gameSel = $('#gameSel');
  for (const g of Games.GAMES) { const o = document.createElement('option'); o.value = g.id; o.textContent = g.name; gameSel.append(o); }
  gameSel.addEventListener('change', () => update({ game: gameSel.value }));
  let lastGame;
  Sync.on(s => {
    const g = Games.byId(s.game);
    if (document.activeElement !== gameSel) gameSel.value = g.id;
    document.body.classList.toggle('game-other', !g.auto);
    document.body.classList.toggle('game-noref', !g.ref);
    if (g.id !== lastGame) {
      if (lastGame !== undefined) setPreview(previewScene); lastGame = g.id;
      // characters of this game for the Character boxes (any name can still be typed)
      $('#charList').innerHTML = ''; for (const c of g.chars || []) $('#charList').append(new Option(c));
    }
  });

  // ---------- bracket screen: which start.gg phase group it shows ----------
  const bkSel = $('#bkGroup');
  let bkFor = '';
  async function loadBkGroups(s) {
    const ev = s.sgg?.eventId || '';
    if (ev === bkFor) return;
    bkFor = ev;
    if (!ev) { bkSel.innerHTML = '<option value="">Load a start.gg event first</option>'; $('#bkScreens').hidden = true; document.body.classList.remove('has-pools'); return; }
    try {
      const j = await sgg('bracket?eventId=' + encodeURIComponent(ev));
      if (bkFor !== ev) return;
      bkSel.innerHTML = '';
      bkSel.append(new Option(`Automatic (now: ${j.group?.name || '–'})`, ''));
      for (const g of j.groups || []) bkSel.append(new Option(g.name, g.id));
      bkSel.value = Sync.state.bracket?.groupId || '';
      screenList(j);
    } catch (e) { bkSel.innerHTML = ''; bkSel.append(new Option('start.gg: ' + e.message, '')); bkFor = ''; $('#bkScreens').hidden = true; document.body.classList.remove('has-pools'); }
  }
  // fixed URLs: a pools overview per phase with pools, a bracket per phase / pool
  function screenList(j) {
    const list = $('#bkScreenList'); list.innerHTML = '';
    const row = (label, url, parent = list) => {
      const d = document.createElement('div'), sp = document.createElement('span'), c = document.createElement('code'), b = document.createElement('button');
      sp.textContent = label; sp.title = label; c.textContent = url;
      b.className = 'copy'; b.type = 'button'; b.textContent = 'Copy'; b.dataset.url = url;
      d.append(sp, c, b); parent.append(d);
    };
    for (const ph of j.phases || []) {
      const groups = (j.groups || []).filter(g => g.phaseId === ph.id);
      if (groups.length > 1) {
        row('Pools · ' + ph.name, `${urlGame}?scene=pools&phase=${ph.id}`);
        const det = document.createElement('details'), sum = document.createElement('summary'), inner = document.createElement('div');
        det.className = 'bk-pools'; sum.textContent = `${ph.name}: bracket of each pool (${groups.length})`; inner.className = 'obs-urls';
        for (const g of groups) row('Pool ' + (g.ident || g.name), `${urlGame}?scene=bracket&group=${g.id}`, inner);
        det.append(sum, inner); list.append(det);
      } else if (groups.length) row('Bracket · ' + ph.name, `${urlGame}?scene=bracket&group=${groups[0].id}`);
    }
    // only for big events: a phase split into pools
    const hasPools = (j.phases || []).some(p => p.count > 1);
    $('#bkScreens').hidden = !hasPools;
    document.body.classList.toggle('has-pools', hasPools);
  }
  $('#bkScreenList').addEventListener('click', async e => {
    const b = e.target.closest('button[data-url]'); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.url); toast('Copied: ' + b.dataset.url); }
    catch { toast('Copy failed: select the text manually'); }
  });
  bkSel.addEventListener('change', () => update({ bracket: { groupId: bkSel.value } }));
  // Challonge doesn't say how many leave a group: the pools screen marks this many (Automatic = top 2 / finalists / under 2 losses)
  const advSel = $('#bkAdvance');
  advSel.addEventListener('change', () => { update({ bracket: { advance: Number(advSel.value) || 0 } }); toast(Number(advSel.value) ? `Pools screen: top ${advSel.value} of each group go through` : 'Pools screen: going through picked automatically'); });
  Sync.on(s => {
    document.body.classList.toggle('is-cg', /^cg:/.test(s.sgg?.eventId || ''));
    if (document.activeElement !== advSel) advSel.value = String(Number(s.bracket?.advance) || 0);
    loadBkGroups(s);
    const want = s.bracket?.groupId || '';
    if (document.activeElement !== bkSel && [...bkSel.options].some(o => o.value === want)) bkSel.value = want;
  });

  Sync.on(render);
  render(Sync.state);
  loadBkGroups(Sync.state);
  fillHistory();
  renderProfiles();
})();
