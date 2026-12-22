/* Layout editor: build custom in-game layouts from blocks.
   The canvas is the real overlay (overlay.html?edit) at 1920 × 1080, scaled to fit; this page draws
   the selection and handles on top and sends every change to it (SLMLayout.setDraft). Layouts are saved
   on the server (/api/layouts); "Use on stream" copies one into the shared state. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const frame = $('#frame'), canvas = $('#canvas'), handles = $('#handles'), wrap = $('#wrap'), props = $('#props');
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }

  const BASE_NAMES = { neon: 'Neon', retro: '16-bit', pro: 'Pro', skate: 'Skate', tv70: '70s TV', none: 'Blank' };
  const DEFAULTS = {
    text: { name: 'Text', x: 760, y: 470, w: 400, h: 90, bind: 'custom', text: 'YOUR TEXT', font: 'Saira Condensed', size: 60, weight: 800, color: '#ffffff', align: 'center', italic: true, upper: true, shadow: true },
    image: { name: 'Image', x: 810, y: 390, w: 300, h: 300, bind: 'custom', src: '', fit: 'contain' },
    shape: { name: 'Shape', x: 760, y: 480, w: 400, h: 110, fill: 'p1', fill2: '', angle: 90, radius: 0, skew: -12, borderW: 0, borderColor: '#ffffff' },
    score: { name: 'Score', x: 900, y: 470, w: 120, h: 110, side: 'p1', mode: 'number', font: 'Saira Condensed', size: 96, weight: 900, color: '#ffffff', onColor: 'accent', offColor: '', gap: 12, dir: 'ltr' },
    ticker: { name: 'Ticker', x: 0, y: 1020, w: 1920, h: 60, bind: 'ticker', text: '', speed: 110, sep: '•', font: 'Saira Condensed', size: 34, weight: 700, color: '#ffffff', upper: true },
    clock: { name: 'Clock', x: 1700, y: 30, w: 190, h: 60, mode: 'time', target: '20:00', doneText: 'STARTING NOW', font: 'Saira Condensed', size: 44, weight: 800, color: '#ffffff', align: 'right', shadow: true },
    video: { name: 'Video', x: 0, y: 0, w: 1920, h: 1080, src: '', fit: 'cover', rate: 1, layer: 'back' },
  };
  const ICON = { text: 'T', image: '▣', shape: '■', score: '#', ticker: '»', clock: '◷', video: '▶', builtin: '★' };

  let layouts = [], L = null, selId = null, ready = false;
  // the preview page reads the layout from here as it loads, so its first frame already shows it (no flash of the plain style)
  window.SLMEditor = { draft: () => (L ? JSON.parse(JSON.stringify(L)) : null) };
  let undo = [], redo = [], gesture = false, gestureT;
  const P = () => frame.contentWindow && frame.contentWindow.SLMLayout;
  let screen = 'game';
  // the blocks of the screen being edited (a screen never edited starts with its built-in parts as they are)
  // screens you add yourself (Starting soon, BRB…) live in L.extra; the tab key is 'x:<id>'
  const extraId = () => (screen.startsWith('x:') ? screen.slice(2) : '');
  const extraCur = () => (L && Array.isArray(L.extra) ? L.extra.find(x => x.id === extraId()) : null);
  function cur() {
    if (!L) return [];
    if (screen === 'game') return withExtras(L.blocks, 'game');
    if (extraId()) { const x = extraCur(); return x ? x.blocks : []; }
    if (!L.screens || typeof L.screens !== 'object' || Array.isArray(L.screens)) L.screens = {};
    if (!Array.isArray(L.screens[screen])) L.screens[screen] = P() ? P().defaultBlocks(L.base, screen).map(b => ({ ...b, id: uid() })) : [];
    return withExtras(L.screens[screen], screen);
  }
  // parts added in later versions (chat message, now playing): put into layouts made before them
  function withExtras(list, sc) {
    for (const [part, p] of Object.entries(partsOf(sc))) if (p.extra && !list.some(b => b.type === 'builtin' && b.part === part)) list.push({ id: uid(), type: 'builtin', part, name: p.name, dx: 0, dy: 0, scale: 1 });
    return list;
  }
  // a blank layout has no built-in parts, except the live cards
  const partOff = b => b.type === 'builtin' && L.base === 'none' && !(partsOf(screen)[b.part] || {}).extra;
  const partsOf = sc => (P() && P().SCREENS[sc] ? P().SCREENS[sc].parts : {});
  const sel = () => L && cur().find(b => b.id === selId);
  const isLive = () => !!(L && Sync.state.style === 'custom' && Sync.state.customLayout && Sync.state.customLayout.id === L.id);

  function template(base, name) {
    return {
      id: uid(), name: name || `My ${BASE_NAMES[base]} layout`, base, ref: '',
      blocks: base === 'none' ? [] : Object.entries(partsOf('game')).map(([part, p]) => ({ id: uid(), type: 'builtin', part, name: p.name, dx: 0, dy: 0, scale: 1 })),
      screens: {}, fonts: [],
    };
  }

  // ---------- saving ----------
  // changes stay in the editor until Save (Ctrl+S): then they are written and, if the layout is on stream, shown in OBS
  let saving = false, dirty = false, saveErr = '';
  function status() {
    const s = $('#saveStatus'), live = isLive();
    s.textContent = saving ? 'Saving…' : saveErr ? 'Not saved: ' + saveErr : dirty ? 'Unsaved changes' : 'Saved';
    s.title = dirty ? (live ? 'Press Save (Ctrl+S): OBS shows the layout as last saved until then' : 'Press Save (Ctrl+S) to keep your changes') : '';
    s.classList.toggle('live', live && !dirty && !saving && !saveErr);
    s.classList.toggle('dirty', (dirty || !!saveErr) && !saving);
    $('#saveBtn').disabled = !L || saving || (!dirty && !saveErr);
    const b = $('#liveBtn'); b.textContent = live ? 'On stream ✓' : 'Use on stream'; b.classList.toggle('on', live);
  }
  function scheduleSave() { dirty = true; status(); }
  async function saveNow() {
    if (!L) return false;
    saving = true; status();
    const sent = JSON.stringify(L);
    try {
      const r = await fetch('/api/layouts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: sent });
      if (!r.ok) throw new Error((await r.json()).error || r.status);
      layouts = await r.json(); saveErr = '';
      if (JSON.stringify(L) === sent) dirty = false; // not if something changed while saving
      if (isLive()) Sync.update({ customLayout: JSON.parse(sent) });
    } catch (e) { saveErr = e.message; toast('Save failed: ' + e.message); }
    saving = false; status(); renderLayoutSel();
    return !saveErr;
  }
  // before leaving a layout with unsaved changes: save them, or drop them
  async function keepChanges() {
    if (!L || !dirty) return true;
    if (confirm(`"${L.name}" has unsaved changes.\n\nOK: save them\nCancel: throw them away`)) return saveNow();
    dirty = false; saveErr = '';
    return true;
  }
  $('#saveBtn').addEventListener('click', async () => { if (await saveNow()) toast(isLive() ? 'Saved: OBS shows it now' : 'Saved'); });

  // ---------- changes (undo, draft, save) ----------
  function begin() {
    if (!gesture) { undo.push(JSON.stringify(L)); if (undo.length > 100) undo.shift(); redo = []; gesture = true; }
    clearTimeout(gestureT); gestureT = setTimeout(() => { gesture = false; }, 700);
  }
  function changed(full) { pushDraft(); scheduleSave(); if (full) { renderLayers(); renderProps(); renderScreenTabs(); } }
  function pushDraft() { const p = P(); if (p) p.setDraft(clone(L)); drawSel(); }
  function step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(L));
    const id = L.id; L = JSON.parse(from.pop());
    if (L.id !== id) return;
    if (!sel()) selId = null;
    changed(true); syncTop();
  }

  // ---------- layouts ----------
  function renderLayoutSel() {
    const s = $('#layoutSel'); s.innerHTML = '';
    for (const x of layouts) { const o = document.createElement('option'); o.value = x.id; o.textContent = x.name + (Sync.state.customLayout && Sync.state.customLayout.id === x.id && Sync.state.style === 'custom' ? '  ● on stream' : ''); s.append(o); }
    if (L) s.value = L.id;
  }
  function syncTop() {
    $('#layoutName').value = L ? L.name : '';
    $('#baseSel').value = L ? L.base : 'neon';
    renderRefSel();
    status();
  }
  function open(layout) {
    dirty = false; saveErr = '';
    L = clone(layout); selId = null; undo = []; redo = [];
    if ((extraId() && !extraCur()) || (!extraId() && isOff(screen))) setScreen(firstScreen()); // that layout has no such screen
    renderLayoutSel(); syncTop(); renderLayers(); renderProps(); pushDraft(); renderScreenTabs(); renderFonts();
    for (const f of L.fonts || []) { try { const ff = new FontFace(f.name, `url("${f.src}")`); ff.load().then(x => document.fonts.add(x)).catch(() => { }); } catch { } }
    try { localStorage.setItem('sf6ov:editorLayout', L.id); } catch { }
  }
  async function createLayout(layout) {
    if (!(await keepChanges())) return false;
    layouts.push(layout); L = layout; await saveNow(); open(layout);
    return true;
  }
  $('#layoutSel').addEventListener('change', async e => {
    const x = layouts.find(l => l.id === e.target.value);
    if (!x) return;
    if (!(await keepChanges())) { renderLayoutSel(); return; }
    open(layouts.find(l => l.id === x.id) || x);
  });
  $('#layoutName').addEventListener('input', e => { begin(); L.name = e.target.value.slice(0, 60) || 'Layout'; scheduleSave(); });
  $('#newBtn').addEventListener('click', async () => {
    const base = $('#newFrom').value;
    if (base.startsWith('tpl:')) { const t = readyMade(base.slice(4)); if (await createLayout(t)) toast(`New layout "${t.name}": change anything you like`); return; }
    if (!(await createLayout(template(base)))) return;
    toast(base === 'none' ? 'New blank layout' : `New layout from ${BASE_NAMES[base]}: move, resize or hide its parts, add your own`);
  });

  // ---------- ready-made layouts (in-game screen; the other screens use the base style) ----------
  const T = (type, o) => ({ ...clone(DEFAULTS[type]), ...o, type, id: uid() });
  const TEMPLATES = {
    clean: { name: 'Clean top bar', base: 'pro', hide: ['p1', 'p2', 'center'], blocks: () => [
      T('shape', { name: 'Bar', x: 460, y: 0, w: 1000, h: 58, fill: '#0d0f16', skew: 0, opacity: 0.94, anim: 'slide-down', dur: 500 }),
      T('shape', { name: 'P1 stripe', x: 460, y: 54, w: 340, h: 4, fill: 'p1', skew: 0, mirror: true, anim: 'wipe', delay: 250 }),
      T('text', { name: 'P1 name', x: 474, y: 4, w: 316, h: 50, bind: 'p1.nameTeam', font: 'Barlow Condensed', size: 32, weight: 700, align: 'left', italic: false, upper: true, shadow: false, mirror: true, anim: 'fade', delay: 300, pulse: true }),
      T('shape', { name: 'P1 score box', x: 800, y: 0, w: 60, h: 58, fill: 'p1', skew: 0, mirror: true, anim: 'slide-down', delay: 150 }),
      T('score', { name: 'P1 score', x: 800, y: 0, w: 60, h: 58, side: 'p1', font: 'Barlow Condensed', size: 42, weight: 900, mirror: true }),
      T('shape', { name: 'Round box', x: 860, y: 0, w: 200, h: 58, fill: '#1a1d29', skew: 0, anim: 'slide-down', delay: 100 }),
      T('text', { name: 'Round', x: 860, y: 3, w: 200, h: 30, bind: 'round', font: 'Barlow Condensed', size: 19, weight: 700, italic: false, shadow: false, pulse: true }),
      T('text', { name: 'Best of', x: 860, y: 30, w: 200, h: 24, bind: 'bestOf', font: 'Barlow Condensed', size: 16, weight: 700, color: 'accent', italic: false, shadow: false }),
      T('text', { name: 'P1 [W]/[L]', x: 474, y: 58, w: 80, h: 26, bind: 'p1.tag', font: 'Barlow Condensed', size: 20, weight: 700, color: 'accent', align: 'left', italic: false, shadow: true, mirror: true }),
    ] },
    corner: { name: 'Corner card', base: 'neon', hide: ['p1', 'p2', 'center'], blocks: () => [
      T('text', { name: 'Round', x: 40, y: 150, w: 520, h: 40, bind: 'round', size: 26, weight: 800, color: 'accent', align: 'left', anim: 'slide-left', pulse: true }),
      T('shape', { name: 'Card', x: 40, y: 192, w: 520, h: 150, fill: '#0b0b12', skew: 0, radius: 14, opacity: 0.9, borderW: 2, borderColor: 'accent', anim: 'slide-left' }),
      T('shape', { name: 'P1 stripe', x: 56, y: 210, w: 8, h: 52, fill: 'p1', skew: 0, radius: 4, anim: 'zoom', delay: 200 }),
      T('shape', { name: 'P2 stripe', x: 56, y: 274, w: 8, h: 52, fill: 'p2', skew: 0, radius: 4, anim: 'zoom', delay: 260 }),
      T('text', { name: 'P1 name', x: 78, y: 208, w: 330, h: 56, bind: 'p1.name', size: 40, weight: 800, align: 'left', anim: 'fade', delay: 300, pulse: true }),
      T('text', { name: 'P2 name', x: 78, y: 272, w: 330, h: 56, bind: 'p2.name', size: 40, weight: 800, align: 'left', anim: 'fade', delay: 360, pulse: true }),
      T('score', { name: 'P1 games', x: 420, y: 222, w: 124, h: 28, side: 'p1', mode: 'pips', onColor: 'p1', gap: 10, dir: 'rtl', anim: 'fade', delay: 400 }),
      T('score', { name: 'P2 games', x: 420, y: 286, w: 124, h: 28, side: 'p2', mode: 'pips', onColor: 'p2', gap: 10, dir: 'rtl', anim: 'fade', delay: 450 }),
      T('text', { name: 'Match point', x: 380, y: 150, w: 180, h: 40, bind: 'custom', text: 'MATCH POINT', size: 22, weight: 800, color: '#ff4d5e', align: 'right', show: 'matchPoint', anim: 'pop' }),
    ] },
    esports: { name: 'Esports bar', base: 'neon', hide: ['p1', 'p2', 'center'], blocks: () => [
      T('shape', { name: 'P1 bar', x: 0, y: 0, w: 860, h: 72, fill: 'p1', fill2: '#0b0b12', angle: 270, skew: 0, opacity: 0.95, mirror: true, anim: 'slide-left', dur: 700 }),
      T('image', { name: 'P1 flag', x: 30, y: 18, w: 48, h: 36, bind: 'p1.flag', fit: 'contain', mirror: true, anim: 'fade', delay: 400 }),
      T('text', { name: 'P1 name', x: 92, y: 8, w: 520, h: 56, bind: 'p1.name', size: 46, weight: 900, align: 'left', mirror: true, anim: 'slide-left', delay: 250, pulse: true }),
      T('score', { name: 'P1 games', x: 620, y: 24, w: 220, h: 24, side: 'p1', mode: 'pips', onColor: '#ffffff', gap: 10, dir: 'rtl', mirror: true, anim: 'fade', delay: 500 }),
      T('shape', { name: 'Centre', x: 860, y: 0, w: 200, h: 92, fill: '#0b0b12', skew: 0, borderW: 3, borderColor: 'accent', anim: 'slide-down' }),
      T('score', { name: 'P1 score', x: 866, y: 4, w: 90, h: 56, side: 'p1', size: 52, weight: 900, color: 'p1' }),
      T('score', { name: 'P2 score', x: 964, y: 4, w: 90, h: 56, side: 'p2', size: 52, weight: 900, color: 'p2' }),
      T('text', { name: 'Round', x: 860, y: 58, w: 200, h: 28, bind: 'round', size: 18, weight: 800, color: 'accent', italic: false, pulse: true }),
    ] },
  };
  function readyMade(key) {
    const t = TEMPLATES[key], L0 = template(t.base, t.name);
    for (const b of L0.blocks) if (t.hide.includes(b.part)) b.hidden = true;
    L0.blocks.push(...t.blocks());
    return L0;
  }

  // ---------- export / import (.slmlayout: the layout + its pictures, fonts and videos in one file) ----------
  const FILE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', webm: 'video/webm', mp4: 'video/mp4' };
  function uploadsIn(obj) {
    const out = new Set();
    JSON.stringify(obj, (k, v) => { if (typeof v === 'string' && /^\/?uploads\/[\w\-.]+$/.test(v)) out.add(v); return v; });
    return [...out];
  }
  const blobToDataUrl = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
  $('#expBtn').addEventListener('click', async () => {
    if (!L) return;
    await saveNow();
    toast('Packing the layout…');
    const files = {};
    for (const u of uploadsIn(L)) {
      try { const r = await fetch(u); if (r.ok) files[u] = await blobToDataUrl(await r.blob()); } catch { }
    }
    const data = { format: 'slm-layout', version: 1, layout: L, files };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (L.name.replace(/[^\w \-]/g, '').trim() || 'layout') + '.slmlayout'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`Exported (${Object.keys(files).length} file${Object.keys(files).length === 1 ? '' : 's'} inside)`);
  });
  $('#impBtn').addEventListener('click', () => $('#impFile').click());
  $('#impFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let data;
    try { data = JSON.parse(await f.text()); } catch { return toast('That file is not a layout'); }
    if (!data || data.format !== 'slm-layout' || !data.layout || !Array.isArray(data.layout.blocks)) return toast('That file is not a layout');
    toast('Importing…');
    const map = {};
    for (const [u, durl] of Object.entries(data.files || {})) {
      const type = FILE_TYPES[(u.split('.').pop() || '').toLowerCase()];
      const m = /^data:[^;,]*;base64,([a-z0-9+/=]+)$/i.exec(String(durl || ''));
      if (!type || !m || !/^\/?uploads\/[\w\-.]+$/.test(u)) continue;
      try {
        const bytes = Uint8Array.from(atob(m[1]), c => c.charCodeAt(0));
        const r = await fetch('/api/upload?slot=layout', { method: 'POST', headers: { 'Content-Type': type }, body: bytes });
        const j = await r.json(); if (r.ok) map[u] = j.url;
      } catch { }
    }
    // point the layout at the copies saved on this PC; anything not brought along is dropped
    const lay2 = JSON.parse(JSON.stringify(data.layout), (k, v) => (typeof v === 'string' && /^\/?uploads\//.test(v) ? map[v] || '' : v));
    lay2.id = uid();
    lay2.name = String(lay2.name || 'Imported layout').slice(0, 50);
    if (layouts.some(x => x.name === lay2.name)) lay2.name += ' (imported)';
    if (!['neon', 'retro', 'pro', 'skate', 'tv70', 'none'].includes(lay2.base)) lay2.base = 'neon';
    if (await createLayout(lay2)) toast(`Imported "${lay2.name}"`);
  });
  $('#dupBtn').addEventListener('click', async () => {
    if (!L) return;
    const c = clone(L); // the copy keeps unsaved changes too; the original stays as last saved
    dirty = false; c.id = uid(); c.name = (L.name + ' copy').slice(0, 60);
    c.blocks.forEach(b => { b.id = uid(); });
    for (const list of Object.values(c.screens || {})) if (Array.isArray(list)) list.forEach(b => { b.id = uid(); });
    for (const x of c.extra || []) (x.blocks || []).forEach(b => { b.id = uid(); });
    if (await createLayout(c)) toast('Copied');
  });
  $('#delBtn').addEventListener('click', async () => {
    if (!L || !confirm(`Delete the layout "${L.name}"?`)) return;
    const wasLive = isLive(), base = L.base;
    dirty = false;
    try { layouts = await (await fetch('/api/layouts?id=' + encodeURIComponent(L.id), { method: 'DELETE' })).json(); } catch { }
    if (wasLive) Sync.update({ style: base === 'none' ? 'neon' : base, customLayout: null });
    if (!layouts.length) await createLayout(template('neon')); else open(layouts[0]);
  });
  $('#liveBtn').addEventListener('click', async () => {
    if (!L) return;
    if (isLive()) { if (dirty) { await saveNow(); return toast('Saved: OBS shows it now'); } return toast('Already on stream: press Save to show changes'); }
    await saveNow();
    Sync.update({ style: 'custom', customLayout: clone(L) });
    toast('On stream: OBS shows this layout now'); status(); renderLayoutSel();
  });
  $('#baseSel').addEventListener('change', e => {
    begin(); L.base = e.target.value;
    if (L.base !== 'none') { // switching from blank: bring the parts in, on every screen already edited
      const lists = [['game', L.blocks], ...Object.entries(L.screens || {})];
      for (const [sc, list] of lists) if (Array.isArray(list)) for (const [part, p] of Object.entries(partsOf(sc)))
        if (!list.some(b => b.type === 'builtin' && b.part === part)) list.unshift({ id: uid(), type: 'builtin', part, name: p.name, dx: 0, dy: 0, scale: 1 });
    }
    if (sel() && partOff(sel())) selId = null;
    changed(true);
  });

  // ---------- game screenshot ----------
  function renderRefSel() {
    const s = $('#refSel'); s.innerHTML = '';
    const add = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; s.append(o); };
    const g = Games.byId(Sync.state.game);
    add('', `Game from the Event tab (${g.name})`);
    for (const x of Games.GAMES) if (x.ref) add(x.ref, x.name);
    if (L && L.ref && L.ref !== 'none' && !Games.GAMES.some(x => x.ref === L.ref)) add(L.ref, 'My screenshot');
    add('upload', 'Upload a screenshot…');
    add('none', 'No screenshot');
    s.value = L ? L.ref || '' : '';
  }
  $('#refSel').addEventListener('change', e => {
    if (e.target.value === 'upload') { e.target.value = L.ref || ''; $('#refFile').click(); return; }
    begin(); L.ref = e.target.value; changed(); renderRefSel();
  });
  $('#refFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const url = await Sync.upload(f, 'layoutref'); begin(); L.ref = url; changed(); renderRefSel(); toast('Screenshot added'); }
    catch (err) { toast('Upload failed: ' + err.message); }
  });

  // ---------- screens (in-game, break, commentary...) ----------
  const SCREEN_ORDER = ['game', 'break', 'casters', 'playcam', 'replay', 'bracket', 'pools'];
  const STD_NAMES = { game: 'In-game', break: 'Break', casters: 'Commentary', playcam: 'Play cam', replay: 'Replay', bracket: 'Bracket', pools: 'Pools' };
  // built-in screens can be renamed (L.names) and removed (L.off): same OBS URL, a removed one shows nothing on stream
  const stdName = k => (L && L.names && typeof L.names[k] === 'string' && L.names[k].trim()) || STD_NAMES[k] || k;
  const isOff = k => !!(L && Array.isArray(L.off) && L.off.includes(k));
  const firstScreen = () => SCREEN_ORDER.find(k => !isOff(k)) || ((L && L.extra && L.extra[0]) ? 'x:' + L.extra[0].id : 'game');
  function renderScreenTabs() {
    const box = $('#screenTabs'); box.innerHTML = '';
    const S = P() ? P().SCREENS : null; if (!S) return;
    for (const k of SCREEN_ORDER) {
      if (isOff(k)) continue;
      const b = document.createElement('button'); b.type = 'button'; b.className = k === screen ? 'on' : '';
      const edited = k === 'game' || (L && L.screens && Array.isArray(L.screens[k]) && L.screens[k].some(x => x.type !== 'builtin' || x.dx || x.dy || (x.scale && x.scale !== 1) || x.hidden));
      b.innerHTML = esc(stdName(k)) + (edited && k !== 'game' ? '<i title="Changed">●</i>' : '');
      b.addEventListener('click', () => setScreen(k));
      box.append(b);
    }
    for (const x of (L && L.extra) || []) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'extra' + ('x:' + x.id === screen ? ' on' : '');
      b.textContent = x.name; b.title = 'Your screen';
      b.addEventListener('click', () => setScreen('x:' + x.id));
      box.append(b);
    }
    const add = document.createElement('select'); add.className = 'add-screen'; add.title = 'Add a screen of your own';
    for (const [v, t] of [['', '+ Add screen'], ...Object.entries(SCREEN_TEMPLATES).map(([k, s]) => [k, s.name])]) { const o = document.createElement('option'); o.value = v; o.textContent = t; add.append(o); }
    const off = SCREEN_ORDER.filter(isOff), gone = trashed();
    if (off.length || gone.length) {
      const g = document.createElement('optgroup'); g.label = 'Bring back';
      for (const k of off) { const o = document.createElement('option'); o.value = 'std:' + k; o.textContent = stdName(k); g.append(o); }
      gone.forEach((x, i) => { const o = document.createElement('option'); o.value = 'trash:' + i; o.textContent = x.name + ' (deleted)'; g.append(o); });
      add.append(g);
    }
    add.addEventListener('change', () => {
      if (!add.value) return;
      if (add.value.startsWith('std:')) { const k = add.value.slice(4); begin(); L.off = L.off.filter(x => x !== k); changed(); setScreen(k); renderScreenTabs(); toast(`"${stdName(k)}" is back`); return; }
      if (add.value.startsWith('trash:')) { restoreScreen(Number(add.value.slice(6))); return; }
      addScreen(add.value);
    });
    box.append(add);
    renderExtraPanel();
  }
  function setScreen(k) {
    if (k === screen) return;
    screen = k; selId = null; hoverId = null; ready = false;
    handles.querySelectorAll('.sel-box, .hover-box, .guide').forEach(n => n.remove());
    frame.src = extraId() ? 'overlay.html?edit=1&scene=custom&screen=' + encodeURIComponent(extraId()) : 'overlay.html?edit=1&scene=' + k;
    renderScreenTabs(); renderLayers(); renderProps();
    waitFrame(() => { pushDraft(); renderLayers(); renderProps(); renderScreenTabs(); });
  }

  // ---------- your own screens ----------
  const overlayBase = () => location.origin + '/overlay.html';
  const screenUrl = id => `${overlayBase()}?scene=custom&screen=${id}`;
  // the id is made from the name, so the same URL works with every layout that has a screen of that name
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'screen';
  function uniqueId(name, skip) {
    const base = slug(name); let id = base, i = 2;
    while ((L.extra || []).some(x => x.id === id && x !== skip)) id = base + '-' + i++;
    return id;
  }
  const BG = o => T('shape', { name: 'Background', x: 0, y: 0, w: 1920, h: 1080, fill: '#0b0b12', fill2: '#241434', angle: 135, skew: 0, layer: 'back', ...o });
  const SCREEN_TEMPLATES = {
    blank: { name: 'Blank screen', blocks: () => [] },
    starting: { name: 'Starting soon', blocks: () => [
      BG(), T('shape', { name: 'Glow line', x: 560, y: 610, w: 800, h: 6, fill: 'p1', fill2: 'p2', angle: 90, skew: 0, glow: true, anim: 'wipe', delay: 300, dur: 900 }),
      T('image', { name: 'Logo', x: 810, y: 150, w: 300, h: 220, bind: 'logo', anim: 'zoom', dur: 800 }),
      T('text', { name: 'Title', x: 260, y: 420, w: 1400, h: 170, bind: 'custom', text: 'STARTING SOON', size: 150, weight: 900, anim: 'pop', delay: 200, glow: true, color: '#ffffff' }),
      T('text', { name: 'Tournament', x: 460, y: 640, w: 1000, h: 70, bind: 'event', size: 48, weight: 800, color: 'accent', anim: 'fade', delay: 500 }),
      T('clock', { name: 'Countdown', x: 760, y: 730, w: 400, h: 110, mode: 'countdown', target: '20:00', doneText: 'ANY MINUTE NOW', size: 84, weight: 900, align: 'center', anim: 'fade', delay: 700 }),
      T('shape', { name: 'Ticker bar', x: 0, y: 1020, w: 1920, h: 60, fill: '#08080e', skew: 0, borderW: 0 }),
      T('ticker', { name: 'Ticker', x: 0, y: 1020, w: 1920, h: 60 }),
    ] },
    brb: { name: 'Be right back', blocks: () => [
      BG({ fill2: '#102a3a' }),
      T('text', { name: 'Title', x: 260, y: 380, w: 1400, h: 170, bind: 'custom', text: 'BE RIGHT BACK', size: 150, weight: 900, anim: 'slide-up', glow: true }),
      T('text', { name: 'Tournament', x: 460, y: 570, w: 1000, h: 70, bind: 'event', size: 48, weight: 800, color: 'accent', anim: 'fade', delay: 300 }),
      T('text', { name: 'Up next', x: 360, y: 680, w: 1200, h: 60, bind: 'ondeck', size: 40, weight: 700, color: '#ffffff', anim: 'fade', delay: 500 }),
      T('shape', { name: 'Ticker bar', x: 0, y: 1020, w: 1920, h: 60, fill: '#08080e', skew: 0 }),
      T('ticker', { name: 'Ticker', x: 0, y: 1020, w: 1920, h: 60 }),
    ] },
    ending: { name: 'Thanks for watching', blocks: () => [
      BG({ fill2: '#2a1020' }),
      T('image', { name: 'Logo', x: 810, y: 170, w: 300, h: 220, bind: 'logo', anim: 'zoom' }),
      T('text', { name: 'Title', x: 160, y: 430, w: 1600, h: 160, bind: 'custom', text: 'THANKS FOR WATCHING', size: 130, weight: 900, anim: 'pop', glow: true }),
      T('text', { name: 'Tournament', x: 460, y: 610, w: 1000, h: 70, bind: 'event', size: 48, weight: 800, color: 'accent', anim: 'fade', delay: 300 }),
      T('text', { name: 'Social', x: 460, y: 700, w: 1000, h: 60, bind: 'social', size: 40, weight: 700, color: '#ffffff', anim: 'fade', delay: 500 }),
    ] },
  };
  function addScreen(kind) {
    if (!L) return;
    const t = SCREEN_TEMPLATES[kind] || SCREEN_TEMPLATES.blank;
    begin();
    L.extra = Array.isArray(L.extra) ? L.extra : [];
    const name = kind === 'blank' ? 'My screen' : t.name;
    const x = { id: uniqueId(name), name, blocks: t.blocks() };
    L.extra.push(x);
    changed();
    setScreen('x:' + x.id);
    toast(`"${name}" added: put its OBS URL in a browser source (left, under Screen)`);
  }
  function renderExtraPanel() {
    const box = $('#extraPanel'); if (!box) return;
    const x = extraCur();
    box.hidden = !x;
    $('#screenStd').hidden = !!x;
    if (!x) {
      if (document.activeElement !== $('#sName')) $('#sName').value = L && L.names && L.names[screen] || '';
      $('#sName').placeholder = STD_NAMES[screen] || '';
      return;
    }
    if (document.activeElement !== $('#xName')) $('#xName').value = x.name;
    $('#xUrl').textContent = screenUrl(x.id);
  }
  $('#xName').addEventListener('input', e => {
    const x = extraCur(); if (!x) return;
    begin(); x.name = e.target.value.slice(0, 40) || 'My screen'; changed();
    renderScreenTabs();
  });
  $('#xName').addEventListener('change', () => { // the URL follows the name once you are done typing
    const x = extraCur(); if (!x) return;
    const id = uniqueId(x.name, x);
    if (id !== x.id) { x.id = id; screen = 'x:' + id; changed(); frame.src = screenUrl(id).replace('?', '?edit=1&'); ready = false; waitFrame(() => { pushDraft(); renderLayers(); }); renderScreenTabs(); toast('New OBS URL: ' + screenUrl(id)); }
  });
  $('#xCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#xUrl').textContent); toast('Copied'); } catch { toast('Select the URL and copy it'); } });
  $('#sName').addEventListener('input', e => {
    if (!L || extraId()) return;
    begin(); L.names = { ...(L.names || {}) };
    const v = e.target.value.slice(0, 40);
    if (v.trim()) L.names[screen] = v; else delete L.names[screen];
    changed(); renderScreenTabs();
  });
  $('#sDel').addEventListener('click', () => {
    if (!L || extraId()) return;
    const k = screen, others = SCREEN_ORDER.filter(x => x !== k && !isOff(x)).length + ((L.extra || []).length);
    if (!others) return toast('Keep at least one screen');
    if (!confirm(`Remove "${stdName(k)}" from this layout?\n\nWhile this layout is on stream, its OBS source shows nothing. Bring it back with + Add screen.`)) return;
    begin(); L.off = [...new Set([...(Array.isArray(L.off) ? L.off : []), k])]; changed();
    setScreen(firstScreen()); renderScreenTabs();
    toast(`"${stdName(k)}" removed`);
  });
  // deleted screens of your own are kept in the layout (L.trash, newest first, up to 10), blocks and all,
  // so + Add screen → Bring back can restore them, even after saving and reopening
  const trashed = () => (L && Array.isArray(L.trash) ? L.trash.filter(x => x && Array.isArray(x.blocks)) : []);
  $('#xDel').addEventListener('click', () => {
    const x = extraCur(); if (!x || !confirm(`Delete the screen "${x.name}"?

You can bring it back later: + Add screen → Bring back.`)) return;
    begin();
    L.extra = L.extra.filter(y => y !== x);
    L.trash = [{ ...x, deleted: Date.now() }, ...trashed()].slice(0, 10);
    changed(); setScreen(firstScreen()); renderScreenTabs();
    toast(`"${x.name}" deleted: + Add screen → Bring back restores it`);
  });
  function restoreScreen(i) {
    const list = trashed(), x = list[i]; if (!x) return;
    begin();
    L.trash = list.filter((_, j) => j !== i);
    const { deleted, ...back } = x;
    back.id = uniqueId(back.name); // its old URL, unless another screen took that name meanwhile
    L.extra = [...(Array.isArray(L.extra) ? L.extra : []), back];
    changed(); setScreen('x:' + back.id); renderScreenTabs();
    toast(`"${back.name}" is back: ${screenUrl(back.id)}`);
  }
  $('#playBtn').addEventListener('click', () => { const p = P(); if (p) p.previewIntro(); });

  // ---------- fonts ----------
  function renderFonts() {
    const box = $('#fontList'); box.innerHTML = '';
    for (const f of (L && L.fonts) || []) {
      const d = document.createElement('div'); d.className = 'fnt';
      const sp = document.createElement('span'); sp.textContent = f.name; sp.style.fontFamily = `"${f.name}"`;
      const x = document.createElement('button'); x.type = 'button'; x.className = 'btn sm ghost'; x.textContent = '✕'; x.title = 'Remove ' + f.name;
      x.addEventListener('click', () => { begin(); L.fonts = L.fonts.filter(g => g !== f); changed(true); renderFonts(); });
      d.append(sp, x); box.append(d);
    }
  }
  const FONT_TYPES = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
  $('#fontAdd').addEventListener('click', () => $('#fontFile').click());
  $('#fontFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f || !L) return;
    const ext = (f.name.split('.').pop() || '').toLowerCase(), type = FONT_TYPES[ext];
    if (!type) return toast('Pick a .ttf, .otf, .woff or .woff2 file');
    try {
      const r = await fetch('/api/upload?slot=font', { method: 'POST', headers: { 'Content-Type': type }, body: f });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status);
      let name = P().fontName(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')) || 'My font';
      if ((L.fonts || []).some(x => x.name === name)) name = (name + ' 2').slice(0, 40);
      begin(); L.fonts = [...(L.fonts || []), { name, src: j.url }]; changed(true); renderFonts();
      // load it here too, for the Font lists
      try { const ff = new FontFace(name, `url("${j.url}")`); document.fonts.add(await ff.load()); } catch { }
      toast(`Font added: ${name}`);
    } catch (err) { toast('Upload failed: ' + err.message); }
  });

  // ---------- OBS resolution ----------
  // layouts are kept on a 1920 × 1080 grid (they work at every size); X, Y, width and height show in the
  // pixels of the chosen size, and the preview page renders at that size (as OBS will) scaled into the grid
  const RES_W = { 720: 1280, 1080: 1920, 1440: 2560, 2160: 3840 };
  const resH = () => (RES_W[Sync.state.res] ? Number(Sync.state.res) : 1080);
  const resK = () => resH() / 1080;
  const PX = new Set(['x', 'y', 'w', 'h', 'dx', 'dy']);
  const toShow = (k, v) => (PX.has(k) && Number.isFinite(Number(v)) ? Math.round(Number(v) * resK()) : v);
  const fromShow = (k, v) => (PX.has(k) ? Math.round(v / resK() * 100) / 100 : v);
  let shownRes = 0;
  function applyRes() {
    const h = resH();
    if (document.activeElement !== $('#resSel')) $('#resSel').value = String(h);
    if (h === shownRes) return;
    const first = !shownRes; shownRes = h;
    frame.style.width = RES_W[h] + 'px'; frame.style.height = h + 'px';
    frame.style.transform = h === 1080 ? '' : `scale(${1080 / h})`; frame.style.transformOrigin = '0 0';
    if (!first) { renderProps(); setTimeout(drawSel, 300); }
  }
  $('#resSel').addEventListener('change', e => Sync.update({ res: Number(e.target.value) }));

  // ---------- canvas scale ----------
  let scale = 0.5, offX = 0, offY = 0;
  function fitCanvas() {
    const w = wrap.clientWidth - 40, h = wrap.clientHeight - 46 - 60;
    scale = Math.max(0.1, Math.min(w / 1920, h / 1080));
    offX = Math.round((wrap.clientWidth - 1920 * scale) / 2); offY = 46 + Math.round((wrap.clientHeight - 46 - 30 - 1080 * scale) / 2);
    canvas.style.transform = `translate(${offX}px, ${offY}px) scale(${scale})`;
    drawSel();
  }
  new ResizeObserver(fitCanvas).observe(wrap);

  // ---------- geometry ----------
  let partRects = {};
  function refreshRects() { const p = P(); partRects = p ? p.rects() : {}; }
  function rectOf(b) {
    if (b.mirrorOf) { const src = cur().find(x => x.id === b.mirrorOf); if (src) { const r = rectOf(src); return { ...r, x: 1920 - r.x - r.w }; } }
    if (b.type === 'builtin') return partRects['builtin:' + b.part] || { x: 0, y: 0, w: 0, h: 0 };
    return { x: +b.x || 0, y: +b.y || 0, w: +b.w || 1, h: +b.h || 1 };
  }
  // hit order = what is drawn on top: front blocks, built-in parts, blocks behind
  function hitOrder() {
    const all = L ? (P() ? P().expand(cur()) : cur()) : [];
    const bl = all.filter(b => { const src = b.mirrorOf ? cur().find(x => x.id === b.mirrorOf) : b; return src && !src.hidden && !src.locked && !partOff(b); });
    return [...bl.filter(b => b.type !== 'builtin' && b.layer !== 'back').reverse(), ...bl.filter(b => b.type === 'builtin'), ...bl.filter(b => b.type !== 'builtin' && b.layer === 'back').reverse()];
  }
  const toStage = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; };
  function hit(pt) { return hitOrder().find(b => { const r = rectOf(b); return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h; }); }

  // ---------- selection drawing ----------
  let hoverId = null;
  function drawSel() {
    if (!ready) return;
    refreshRects();
    handles.querySelectorAll('.sel-box, .hover-box').forEach(n => n.remove());
    const hv = hoverId && hoverId !== selId && L && cur().find(b => b.id === hoverId);
    if (hv) { const r = rectOf(hv), d = document.createElement('div'); d.className = 'hover-box'; place(d, r); handles.append(d); }
    const b = sel(); if (!b) return;
    const r = rectOf(b), box = document.createElement('div');
    box.className = 'sel-box' + (b.locked ? ' locked' : ''); place(box, r);
    const hs = b.locked ? [] : b.type === 'builtin' ? ['nw', 'ne', 'sw', 'se'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    for (const h of hs) { const k = document.createElement('i'); k.className = 'h ' + h; k.dataset.h = h; k.style.transform = `translate(-50%, -50%) scale(${1 / scale})`; box.append(k); }
    box.style.outlineWidth = 2 / scale + 'px';
    handles.append(box);
    if (b.mirror && b.type !== 'builtin') { // its P2 copy
      const m = document.createElement('div'); m.className = 'hover-box mirror'; place(m, { ...r, x: 1920 - r.x - r.w }); m.style.outlineWidth = 2 / scale + 'px'; handles.append(m);
    }
  }
  function place(d, r) { d.style.left = r.x + 'px'; d.style.top = r.y + 'px'; d.style.width = r.w + 'px'; d.style.height = r.h + 'px'; }
  setInterval(() => { if (!drag) drawSel(); }, 400); // built-in parts animate in: keep the box on them

  // ---------- snapping ----------
  function snapLines(skipId) {
    const xs = [0, 960, 1920], ys = [0, 540, 1080];
    for (const b of cur()) {
      if (b.id === skipId || b.hidden || partOff(b)) continue;
      const r = rectOf(b); if (!r.w) continue;
      xs.push(r.x, r.x + r.w / 2, r.x + r.w); ys.push(r.y, r.y + r.h / 2, r.y + r.h);
    }
    return { xs, ys };
  }
  function snap1(vals, lines, tol) {
    let best = null;
    for (const v of vals) for (const l of lines) { const d = l - v; if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, l }; }
    return best;
  }
  function guides(gx, gy) {
    handles.querySelectorAll('.guide').forEach(n => n.remove());
    for (const [v, cls] of [[gx, 'v'], [gy, 'h']]) {
      if (v == null) continue;
      const g = document.createElement('div'); g.className = 'guide ' + cls;
      if (cls === 'v') { g.style.left = v + 'px'; g.style.width = 2 / scale + 'px'; } else { g.style.top = v + 'px'; g.style.height = 2 / scale + 'px'; }
      handles.append(g);
    }
  }

  // ---------- drag / resize ----------
  let drag = null, mirrored = false;
  handles.addEventListener('mousedown', e => {
    if (e.button !== 0 || !L) return;
    refreshRects();
    const pt = toStage(e), h = e.target.dataset && e.target.dataset.h;
    let b = h ? sel() : null;
    if (!b) {
      b = hit(pt);
      if (b && b.mirrorOf) { mirrored = true; b = cur().find(x => x.id === b.mirrorOf); } else mirrored = false;
      selId = b ? b.id : null; renderLayers(); renderProps(); drawSel();
      if (!b) return;
    } else mirrored = false;
    refreshRects();
    drag = { b, h, start: pt, orig: clone(b), rect: rectOf(b), lines: snapLines(b.id), moved: false, mirrored };
    e.preventDefault();
  });
  addEventListener('mousemove', e => {
    if (!drag) {
      if (!L || !ready || e.target !== handles) return;
      const b = hit(toStage(e)), id = b ? b.mirrorOf || b.id : null;
      if (id !== hoverId) { hoverId = id; drawSel(); }
      return;
    }
    const pt = toStage(e); let dx = (pt.x - drag.start.x) * (drag.mirrored ? -1 : 1), dy = pt.y - drag.start.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 2) return;
    if (!drag.moved) { begin(); drag.moved = true; }
    gesture = true; clearTimeout(gestureT);
    const { b, orig, rect: r0 } = drag, tol = e.altKey ? 0 : 8 / Math.max(scale, 0.3);
    let gx = null, gy = null;
    if (!drag.h) { // move
      const sx = snap1([r0.x + dx, r0.x + dx + r0.w / 2, r0.x + dx + r0.w], drag.lines.xs, tol);
      const sy = snap1([r0.y + dy, r0.y + dy + r0.h / 2, r0.y + dy + r0.h], drag.lines.ys, tol);
      if (sx) { dx += sx.d; gx = sx.l; } if (sy) { dy += sy.d; gy = sy.l; }
      if (b.type === 'builtin') { b.dx = Math.round(orig.dx + dx); b.dy = Math.round(orig.dy + dy); }
      else { b.x = Math.round(orig.x + dx); b.y = Math.round(orig.y + dy); }
    } else if (b.type === 'builtin') { // uniform scale around the middle
      const sxSign = drag.h.includes('w') ? -1 : 1, sySign = drag.h.includes('n') ? -1 : 1;
      const grow = Math.max((r0.w + 2 * sxSign * dx) / r0.w, (r0.h + 2 * sySign * dy) / r0.h);
      b.scale = Math.round(Math.min(6, Math.max(0.1, (orig.scale || 1) * grow)) * 100) / 100;
    } else { // resize a box
      let x = orig.x, y = orig.y, w = orig.w, hh = orig.h;
      const H = drag.h;
      if (H.includes('e')) { const s = snap1([x + w + dx], drag.lines.xs, tol); if (s) { dx += s.d; gx = s.l; } w = orig.w + dx; }
      if (H.includes('w')) { const s = snap1([x + dx], drag.lines.xs, tol); if (s) { dx += s.d; gx = s.l; } x = orig.x + dx; w = orig.w - dx; }
      if (H.includes('s')) { const s = snap1([y + hh + dy], drag.lines.ys, tol); if (s) { dy += s.d; gy = s.l; } hh = orig.h + dy; }
      if (H.includes('n')) { const s = snap1([y + dy], drag.lines.ys, tol); if (s) { dy += s.d; gy = s.l; } y = orig.y + dy; hh = orig.h - dy; }
      if (e.shiftKey && H.length === 2) { // keep the shape
        const k = Math.max(w / orig.w, hh / orig.h); const nw = orig.w * k, nh = orig.h * k;
        if (H.includes('w')) x = orig.x + orig.w - nw; if (H.includes('n')) y = orig.y + orig.h - nh;
        w = nw; hh = nh; gx = gy = null;
      }
      if (w < 4) { if (H.includes('w')) x -= 4 - w; w = 4; }
      if (hh < 4) { if (H.includes('n')) y -= 4 - hh; hh = 4; }
      Object.assign(b, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(hh) });
    }
    guides(gx, gy);
    pushDraft(); renderProps(true);
  });
  addEventListener('mouseup', () => {
    if (!drag) return;
    const moved = drag.moved; drag = null; guides(null, null);
    gesture = false;
    if (moved) { scheduleSave(); renderProps(); }
  });

  // ---------- keys ----------
  addEventListener('keydown', e => {
    const typing = e.target.closest('input, select, textarea');
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === 's') { e.preventDefault(); $('#saveBtn').click(); return; }
    if (mod && k === 'z' && !typing) { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); return; }
    if (mod && k === 'y' && !typing) { e.preventDefault(); step(redo, undo); return; }
    if (typing) return;
    const b = sel(); if (!b) return;
    if (e.key === 'Escape') { selId = null; renderLayers(); renderProps(); drawSel(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); removeBlock(b); return; }
    if (mod && k === 'd') { e.preventDefault(); duplicate(b); return; }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrows && !b.locked) {
      e.preventDefault(); begin();
      const n = e.shiftKey ? 10 : 1;
      if (b.type === 'builtin') { b.dx = (b.dx || 0) + arrows[0] * n; b.dy = (b.dy || 0) + arrows[1] * n; }
      else { b.x += arrows[0] * n; b.y += arrows[1] * n; }
      changed(); renderProps(true);
    }
  });

  // ---------- blocks ----------
  function addBlock(type) {
    if (!L) return;
    begin();
    const b = { id: uid(), type, ...clone(DEFAULTS[type]) };
    const same = cur().filter(x => x.type === type).length;
    if (same) { b.name += ' ' + (same + 1); b.x += 20 * (same % 8); b.y += 20 * (same % 8); }
    cur().push(b); selId = b.id; changed(true);
  }
  function duplicate(b) {
    if (b.type === 'builtin') return toast('Built-in parts can\'t be copied');
    begin();
    const c = clone(b); c.id = uid(); c.name = (b.name + ' copy').slice(0, 40); c.x += 20; c.y += 20;
    cur().splice(cur().indexOf(b) + 1, 0, c); selId = c.id; changed(true);
  }
  function removeBlock(b) {
    begin();
    if (b.type === 'builtin') { b.hidden = true; toast(`${b.name} hidden (show it again with the eye in Layers)`); }
    else { cur().splice(cur().indexOf(b), 1); selId = null; }
    changed(true);
  }
  document.querySelectorAll('[data-add]').forEach(btn => btn.addEventListener('click', () => addBlock(btn.dataset.add)));

  // ---------- layers ----------
  function renderLayers() {
    const box = $('#layers'); box.innerHTML = '';
    if (!L) return;
    const row = b => {
      const d = document.createElement('div'); d.className = 'layer' + (b.id === selId ? ' on' : '') + (b.hidden ? ' hid' : '');
      d.innerHTML = `<span class="ic">${ICON[b.type] || '?'}</span><span class="nm">${esc(b.name || b.type)}</span>`;
      const tb = (txt, title, fn, act) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'tb' + (act ? ' act' : ''); x.textContent = txt; x.title = title; x.addEventListener('click', ev => { ev.stopPropagation(); fn(); }); d.append(x); };
      if (b.type !== 'builtin') {
        tb('▲', 'Bring forward', () => moveBlock(b, 1));
        tb('▼', 'Send back', () => moveBlock(b, -1));
      }
      tb(b.locked ? '🔒' : '🔓', b.locked ? 'Unlock' : 'Lock (can\'t be moved on the canvas)', () => { begin(); b.locked = !b.locked; changed(true); }, b.locked);
      tb(b.hidden ? '◌' : '◉', b.hidden ? 'Show' : 'Hide', () => { begin(); b.hidden = !b.hidden; changed(true); }, !b.hidden);
      d.addEventListener('click', () => { selId = b.id; renderLayers(); renderProps(); drawSel(); });
      d.addEventListener('mouseenter', () => { hoverId = b.id; drawSel(); });
      d.addEventListener('mouseleave', () => { hoverId = null; drawSel(); });
      return d;
    };
    const sep = t => { const d = document.createElement('div'); d.className = 'layer sep'; d.textContent = t; box.append(d); };
    const front = cur().filter(b => b.type !== 'builtin' && b.layer !== 'back').reverse();
    const parts = cur().filter(b => b.type === 'builtin' && !partOff(b));
    const backs = cur().filter(b => b.type !== 'builtin' && b.layer === 'back').reverse();
    if (front.length) { sep('In front'); front.forEach(b => box.append(row(b))); }
    if (parts.length) { sep(`${BASE_NAMES[L.base]} parts`); parts.forEach(b => box.append(row(b))); }
    if (backs.length) { sep('Behind'); backs.forEach(b => box.append(row(b))); }
    if (!front.length && !parts.length && !backs.length) box.innerHTML = '<p class="hint">Nothing yet: add a block above.</p>';
  }
  function moveBlock(b, dir) { // within its own layer
    const list = cur(), same = list.filter(x => x.type !== 'builtin' && (x.layer === 'back') === (b.layer === 'back'));
    const i = same.indexOf(b), j = i + dir;
    if (j < 0 || j >= same.length) return;
    begin();
    const a = list.indexOf(b), c = list.indexOf(same[j]);
    [list[a], list[c]] = [list[c], list[a]];
    changed(true);
  }

  // ---------- properties ----------
  const lay = () => P() || {};
  const COLOR_OPTS = { p1: 'Player 1 colour', p2: 'Player 2 colour', accent: 'Accent colour', custom: 'My colour' };
  function fontOpts() {
    const X = lay(), o = {};
    for (const f of (L && L.fonts) || []) o[f.name] = f.name + '  (yours)';
    for (const f of X.FONTS || []) o[f] = f;
    return o;
  }
  function fieldsFor(b) {
    const X = lay();
    const common = [
      ['name', 'Name', 'text'],
      ['_row', [['x', 'X', 'num'], ['y', 'Y', 'num']]],
      ['_row', [['w', 'Width', 'num'], ['h', 'Height', 'num']]],
      ['_row', [['rot', 'Rotate °', 'num'], ['opacity', 'Opacity', 'pct']]],
      ['show', 'Visible', 'select', X.SHOWS],
      ['anim', 'Entry animation', 'select', X.ANIMS],
      ['_row', [['delay', 'Delay (ms)', 'num'], ['dur', 'Length (ms)', 'num']], x => x.anim && x.anim !== 'none'],
      ['_checks', [['pulse', 'Pulse when it changes'], ['mirror', 'Mirror for P2']]],
      ['_checks', [['flipImg', 'Flip the picture on the P2 copy']], x => x.mirror && x.type === 'image'],
      ['_note', 'Mirror: build it for P1, a flipped copy for P2 sits on the other side (P1 links and colours turn into P2).', x => x.mirror],
      ['layer', 'Layer', 'select', { front: 'In front of the built-in parts', back: 'Behind the built-in parts' }],
    ];
    if (b.type === 'builtin') return [
      ['_note', `Part of the ${BASE_NAMES[L.base]} style, with its own animations. Drag to move, a corner to resize.`],
      ['scale', 'Size', 'range', [0.3, 3, 0.01]],
      ['_row', [['dx', 'Move X', 'num'], ['dy', 'Move Y', 'num']]],
      ['opacity', 'Opacity', 'pct'],
      ['hidden', 'Hide this part', 'check'],
      ['_reset', 'Back to the original place'],
    ];
    const t = {
      text: [
        ['bind', 'Shows', 'select', X.TEXT_BINDS],
        ['text', 'Text', 'text', null, x => x.bind === 'custom'],
        ['font', 'Font', 'select', fontOpts()],
        ['_row', [['size', 'Size', 'num'], ['weight', 'Weight', 'select', { 400: 'Regular', 600: 'Semi-bold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' }]]],
        ['color', 'Colour', 'color'],
        ['_row', [['align', 'Align', 'select', { left: 'Left', center: 'Centre', right: 'Right' }], ['spacing', 'Letter spacing', 'num']]],
        ['_checks', [['italic', 'Italic'], ['upper', 'CAPITALS'], ['shadow', 'Shadow'], ['glow', 'Glow']]],
        ['_row', [['strokeW', 'Outline', 'num'], ['strokeColor', 'Outline colour', 'color']]],
        ['_note', 'Long names shrink to fit the box.'],
      ],
      image: [
        ['bind', 'Shows', 'select', X.IMAGE_BINDS],
        ['src', 'Picture', 'upload', null, x => x.bind === 'custom'],
        ['fit', 'Fit', 'select', { contain: 'Whole picture', cover: 'Fill the box (crop)', fill: 'Stretch' }],
        ['radius', 'Round corners', 'num'],
      ],
      shape: [
        ['fill', 'Colour', 'color'],
        ['fill2', 'Fade to (gradient)', 'color', 'none'],
        ['angle', 'Gradient angle', 'num', null, x => !!x.fill2],
        ['_row', [['skew', 'Slant °', 'num'], ['radius', 'Round corners', 'num']]],
        ['_row', [['borderW', 'Border', 'num'], ['borderColor', 'Border colour', 'color']]],
        ['_checks', [['glow', 'Glow']]],
      ],
      score: [
        ['side', 'Player', 'select', { p1: 'Player 1', p2: 'Player 2' }],
        ['mode', 'Show as', 'select', { number: 'Number', pips: 'Dots (one per game to win)' }],
        ['font', 'Font', 'select', fontOpts(), x => x.mode !== 'pips'],
        ['_row', [['size', 'Size', 'num'], ['weight', 'Weight', 'select', { 400: 'Regular', 700: 'Bold', 900: 'Black' }]], x => x.mode !== 'pips'],
        ['color', 'Colour', 'color', null, x => x.mode !== 'pips'],
        ['onColor', 'Won dot colour', 'color', null, x => x.mode === 'pips'],
        ['offColor', 'Empty dot colour', 'color', 'default', x => x.mode === 'pips'],
        ['onSrc', 'Won dot picture (optional)', 'upload', null, x => x.mode === 'pips'],
        ['offSrc', 'Empty dot picture (optional)', 'upload', null, x => x.mode === 'pips'],
        ['_row', [['gap', 'Gap', 'num'], ['count', 'Dots (0 = from BO)', 'num']], x => x.mode === 'pips'],
        ['dir', 'Fill from', 'select', { ltr: 'Left', rtl: 'Right' }, x => x.mode === 'pips'],
        ['_checks', [['square', 'Square dots']], x => x.mode === 'pips'],
      ],
      ticker: [
        ['bind', 'Shows', 'select', { ticker: 'Ticker text (Event tab)', ...X.TEXT_BINDS }],
        ['text', 'Text (split items with | )', 'text', null, x => x.bind === 'custom'],
        ['_row', [['speed', 'Speed (px/s)', 'num'], ['sep', 'Between items', 'text']]],
        ['font', 'Font', 'select', fontOpts()],
        ['_row', [['size', 'Size', 'num'], ['weight', 'Weight', 'select', { 400: 'Regular', 600: 'Semi-bold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' }]]],
        ['color', 'Colour', 'color'],
        ['_checks', [['italic', 'Italic'], ['upper', 'CAPITALS'], ['shadow', 'Shadow']]],
        ['_note', 'Put a Shape behind it for a bar.'],
      ],
      clock: [
        ['mode', 'Shows', 'select', { time: 'Time now', countdown: 'Countdown to a time' }],
        ['target', 'Count down to (HH:MM, 24 h)', 'text', null, x => x.mode === 'countdown'],
        ['doneText', 'When it reaches zero', 'text', null, x => x.mode === 'countdown'],
        ['_checks', [['h12', '12-hour (AM / PM)']], x => x.mode !== 'countdown'],
        ['font', 'Font', 'select', fontOpts()],
        ['_row', [['size', 'Size', 'num'], ['weight', 'Weight', 'select', { 400: 'Regular', 700: 'Bold', 900: 'Black' }]]],
        ['color', 'Colour', 'color'],
        ['_row', [['align', 'Align', 'select', { left: 'Left', center: 'Centre', right: 'Right' }], ['spacing', 'Letter spacing', 'num']]],
        ['_checks', [['italic', 'Italic'], ['shadow', 'Shadow'], ['glow', 'Glow']]],
      ],
      video: [
        ['src', 'Video (WebM or MP4, loops, no sound)', 'upload', 'video/webm,video/mp4'],
        ['fit', 'Fit', 'select', { cover: 'Fill the box (crop)', contain: 'Whole video', fill: 'Stretch' }],
        ['rate', 'Speed', 'select', { 0.5: 'Half', 0.75: '75 %', 1: 'Normal', 1.5: '150 %', 2: 'Double' }],
        ['radius', 'Round corners', 'num'],
        ['_note', 'For a moving background: make it 1920 × 1080 and put it Behind the built-in parts (hide the break screen\'s Background part).'],
      ],
    }[b.type] || [];
    return [...t, ['_hr'], ...common];
  }

  function renderProps(valuesOnly) {
    if (valuesOnly) { // while dragging: update the numbers only
      props.querySelectorAll('[data-f]').forEach(inp => { const b = sel(); if (b && document.activeElement !== inp && inp.type === 'number') inp.value = toShow(inp.dataset.f, b[inp.dataset.f] ?? ''); });
      return;
    }
    if (props.contains(document.activeElement) && document.activeElement.matches('input[type=text], input[type=number]')) return;
    props.innerHTML = '';
    const b = sel();
    if (!b) {
      props.innerHTML = `<h2>Properties</h2><p class="props-empty">Click a block on the screen, or add one on the left.</p>
        <hr><p class="hint"><b>How it works</b><br>The ${L && L.base !== 'none' ? BASE_NAMES[L.base] : ''} built-in parts keep their animations: move, resize or hide them.<br>
        Add your own text, pictures, shapes and scores on top (or behind).<br><b>Save</b> (Ctrl+S) keeps your changes; <b>Use on stream</b> puts the layout in OBS. While it is on stream, OBS shows what you save.</p>`;
      return;
    }
    const head = document.createElement('div'); head.className = 'props-head';
    head.innerHTML = `<h2>${esc(ICON[b.type])} ${b.type === 'builtin' ? 'Built-in part' : b.type[0].toUpperCase() + b.type.slice(1)}</h2>`;
    const del = document.createElement('button'); del.type = 'button'; del.className = 'btn sm danger';
    del.textContent = b.type === 'builtin' ? 'Hide' : 'Delete'; del.addEventListener('click', () => removeBlock(b));
    if (b.type !== 'builtin') { const dup = document.createElement('button'); dup.type = 'button'; dup.className = 'btn sm'; dup.textContent = 'Copy'; dup.addEventListener('click', () => duplicate(b)); head.append(dup); }
    head.append(del);
    props.append(head);
    for (const f of fieldsFor(b)) { const n = field(b, f); if (n) props.append(n); }
  }
  function set(b, k, v, full) { begin(); b[k] = v; changed(full); if (full) renderProps(); }
  function field(b, f) {
    const [k, label, kind, opts, when] = f;
    if (k === '_hr') return document.createElement('hr');
    if (k === '_note') { if (kind && !kind(b)) return null; const p = document.createElement('p'); p.className = 'hint'; p.style.margin = '0 0 10px'; p.textContent = label; return p; }
    if (k === '_reset') { const x = document.createElement('button'); x.type = 'button'; x.className = 'btn sm'; x.textContent = label; x.addEventListener('click', () => { begin(); Object.assign(b, { dx: 0, dy: 0, scale: 1, opacity: 1, hidden: false }); changed(true); }); return x; }
    if (k === '_row') { if (kind && !kind(b)) return null; const r = document.createElement('div'); r.className = 'row'; for (const g of label) { const n = field(b, g); if (n) r.append(n); } return r.children.length ? r : null; }
    if (k === '_checks') {
      if (kind && !kind(b)) return null;
      const r = document.createElement('div'); r.style.display = 'flex'; r.style.flexWrap = 'wrap'; r.style.columnGap = '14px';
      for (const [ck, cl] of label) r.append(checkbox(b, ck, cl));
      return r;
    }
    if (when && !when(b)) return null;
    if (kind === 'check') return checkbox(b, k, label);
    const wrapF = document.createElement('label'); wrapF.className = 'fld';
    const sp = document.createElement('span'); sp.textContent = label; wrapF.append(sp);
    let inp;
    if (kind === 'text' || kind === 'num') {
      inp = document.createElement('input'); inp.type = kind === 'num' ? 'number' : 'text';
      inp.value = kind === 'num' ? toShow(k, b[k] ?? 0) : (b[k] ?? ''); inp.dataset.f = k;
      if (kind === 'text') inp.maxLength = 120;
      inp.addEventListener('input', () => {
        const v = kind === 'num' ? Number(inp.value) : inp.value;
        if (kind === 'num' && !Number.isFinite(v)) return;
        begin(); b[k] = kind === 'num' ? fromShow(k, v) : v; changed(); if (k === 'name') renderLayers();
      });
      wrapF.append(inp);
    } else if (kind === 'select') {
      inp = document.createElement('select');
      for (const [v, t] of Object.entries(opts || {})) { const o = document.createElement('option'); o.value = v; o.textContent = t; inp.append(o); }
      const cur = b[k] ?? (k === 'show' ? 'always' : k === 'layer' ? 'front' : Object.keys(opts || {})[0]);
      inp.value = String(cur);
      inp.addEventListener('change', () => { const v = /^\d+$/.test(inp.value) && k === 'weight' ? Number(inp.value) : inp.value; set(b, k, v, true); if (k === 'layer') renderLayers(); });
      wrapF.append(inp);
    } else if (kind === 'pct' || kind === 'range') {
      const [lo, hi, st] = kind === 'pct' ? [0, 1, 0.05] : opts;
      const r = document.createElement('div'); r.className = 'rangef';
      inp = document.createElement('input'); inp.type = 'range'; inp.min = lo; inp.max = hi; inp.step = st;
      inp.value = b[k] ?? 1;
      const out = document.createElement('output');
      const show = () => { out.textContent = Math.round(Number(inp.value) * 100) + ' %'; };
      show();
      inp.addEventListener('input', () => { begin(); b[k] = Number(inp.value); show(); changed(); });
      r.append(inp, out); wrapF.append(r);
    } else if (kind === 'color') {
      const r = document.createElement('div'); r.className = 'colorf';
      const s = document.createElement('select');
      const entries = { ...(opts === 'none' ? { '': 'None' } : opts === 'default' ? { '': 'See-through white' } : {}), ...COLOR_OPTS };
      for (const [v, t] of Object.entries(entries)) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.append(o); }
      const c = document.createElement('input'); c.type = 'color';
      const cur = b[k] || '';
      const isHex = /^#[0-9a-f]{6}/i.test(cur);
      s.value = isHex ? 'custom' : (cur || (opts === 'none' || opts === 'default' ? '' : 'custom'));
      c.value = isHex ? cur.slice(0, 7) : '#ffffff';
      c.hidden = s.value !== 'custom';
      s.addEventListener('change', () => { c.hidden = s.value !== 'custom'; set(b, k, s.value === 'custom' ? c.value : s.value, true); });
      c.addEventListener('input', () => { begin(); b[k] = c.value; changed(); });
      r.append(s, c); wrapF.append(r);
    } else if (kind === 'upload') {
      const r = document.createElement('div'); r.className = 'upl';
      const isVideo = /video/.test(opts || '');
      const im = document.createElement(isVideo ? 'video' : 'img'); if (isVideo) { im.muted = true; im.loop = true; im.autoplay = true; } else im.alt = '';
      const url = lay().safeUrl ? lay().safeUrl(b[k]) : '';
      if (url) im.src = url; else im.style.visibility = 'hidden';
      const file = document.createElement('input'); file.type = 'file'; file.accept = opts || 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'; file.hidden = true;
      const up = document.createElement('button'); up.type = 'button'; up.className = 'btn sm'; up.textContent = 'Upload…'; up.addEventListener('click', () => file.click());
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn sm ghost'; rm.textContent = 'Remove'; rm.hidden = !url; rm.addEventListener('click', () => set(b, k, '', true));
      file.addEventListener('change', async () => {
        const f0 = file.files[0]; if (!f0) return;
        if (isVideo) toast('Uploading the video…');
        try { const u = await Sync.upload(f0, 'layout'); set(b, k, u, true); if (isVideo) toast('Video added'); } catch (err) { toast('Upload failed: ' + err.message); }
      });
      r.append(im, up, rm, file); wrapF.append(r);
      wrapF.addEventListener('click', e => { if (e.target === wrapF || e.target === sp) e.preventDefault(); });
    }
    return wrapF;
  }
  function checkbox(b, k, label) {
    const l = document.createElement('label'); l.className = 'check';
    const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!b[k];
    c.addEventListener('change', () => set(b, k, c.checked, true));
    l.append(c, document.createTextNode(label));
    return l;
  }

  // ---------- start ----------
  async function load() {
    try { layouts = await (await fetch('/api/layouts', { cache: 'no-store' })).json(); } catch { layouts = []; }
    if (!Array.isArray(layouts)) layouts = [];
    const want = new URLSearchParams(location.search).get('id') || (Sync.state.style === 'custom' && Sync.state.customLayout && Sync.state.customLayout.id) || localStorage.getItem('sf6ov:editorLayout');
    const first = layouts.find(x => x.id === want) || layouts[0];
    if (first) open(first);
    else { // first visit: start from the style in use
      const st = ['neon', 'retro', 'pro', 'skate', 'tv70'].includes(Sync.state.style) ? Sync.state.style : 'neon';
      await createLayout(template(st));
      toast(`Started from your ${BASE_NAMES[st]} style: move, resize or hide its parts and add your own`);
    }
  }
  // wait for the canvas page (its layout script + first state)
  function waitFrame(done) {
    const w = frame.contentWindow;
    const want = extraId() ? 'custom' : screen;
    const ok = w && w.SLMLayout && w.SLMOverlay && w.SLMLayout.SCENE === want && (!extraId() || w.location.search.includes('screen=' + extraId())) && w.document.readyState === 'complete' && Sync.state && Sync.status === 'live';
    if (!ok) return setTimeout(() => waitFrame(done), 150);
    ready = true; fitCanvas(); done();
  }
  waitFrame(load);
  Sync.on(() => { applyRes(); if (ready) { status(); renderLayoutSel(); } });
  applyRes();
  // closing with unsaved changes: the browser asks (in the app, main.js shows the question)
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
