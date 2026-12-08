/* Settings tab (desktop app only): layout presets, window, shortcuts, updates.
   The settings live in the app (main.js → app-settings.json); this page shows and changes them. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const app = window.sf6app;
  const A = window.SF6Actions;
  const panel = $('[data-panel="settings"]');
  if (!app || !app.getSettings) { // phone / browser: no Settings tab
    const wasOpen = panel && !panel.hidden;
    if (panel) panel.remove();
    const tab = $('[data-tab="settings"]'); if (tab) tab.remove();
    if (wasOpen && A && A.showTab) A.showTab('match');
    return;
  }
  const HK = window.SLMHotkeys;
  let S = null; // settings from the app
  const toast = msg => A.toast && A.toast(msg);

  const el = {
    pName: $('#presetName'), pSave: $('#presetSave'), pList: $('#presetList'), pStart: $('#presetStart'),
    top: $('#setTop'), login: $('#setLogin'), zoom: $('#setZoom'),
    hk: $('#hkTable'), hkReset: $('#hkReset'),
    ver: $('#setVersion'), auto: $('#setAutoUpd'), check: $('#setCheckUpd'), updMsg: $('#setUpdMsg'),
  };

  // Match & OBS: kept by the panel itself (control.js prefs), so they work before the app settings load
  for (const [id, k] of [['#setConfirm', 'confirm'], ['#setSound', 'sound'], ['#setObsAuto', 'obsAuto']]) {
    const box = $(id); if (!box) continue;
    box.checked = !!A.pref(k);
    box.addEventListener('change', () => A.setPref(k, box.checked));
  }

  async function set(patch) { const r = await app.setSettings(patch); if (r) { S = r; render(); } return r; }

  // ---------- render ----------
  function render() {
    if (!S) return;
    el.ver.textContent = 'Version ' + S.version;
    el.auto.checked = !!S.autoUpdate;
    el.top.checked = !!S.alwaysOnTop;
    el.login.checked = !!S.openAtLogin;
    el.login.disabled = !S.packaged;
    el.login.closest('label').title = S.packaged ? '' : 'Only in the installed app';
    el.zoom.value = String(S.zoom);
    renderPresets();
    renderKeys();
    A.setAppKeys(S.hotkeys.app);
  }

  function viewText(p) {
    const v = p.view || {};
    const cols = v.preview && v.chat ? 'Preview + Chat' : v.preview ? 'Preview' : v.chat ? 'Chat' : 'Panel only';
    return `${p.maximized ? 'Full screen' : p.width + ' × ' + p.height} · ${cols} · ${Math.round((p.zoom || 1) * 100)} %`;
  }
  function renderPresets() {
    el.pList.innerHTML = '';
    for (const p of S.presets) {
      const row = document.createElement('div'); row.className = 'preset';
      const b = document.createElement('b'); b.textContent = p.name;
      const meta = document.createElement('span'); meta.className = 'hint'; meta.textContent = viewText(p);
      row.append(b, meta);
      if (S.startPreset === p.name) { const st = document.createElement('span'); st.className = 'star'; st.textContent = '★ opens with'; row.append(st); }
      const use = document.createElement('button'); use.className = 'btn sm'; use.type = 'button'; use.textContent = 'Apply';
      use.addEventListener('click', () => applyPreset(p.name));
      const del = document.createElement('button'); del.className = 'btn ghost sm'; del.type = 'button'; del.textContent = '✕'; del.title = 'Delete ' + p.name;
      del.addEventListener('click', async () => { if (confirm(`Delete the preset "${p.name}"?`)) { S = await app.deletePreset(p.name); render(); } });
      row.append(use, del);
      el.pList.append(row);
    }
    el.pStart.innerHTML = '<option value="">Same as when I closed it</option>';
    for (const p of S.presets) { const o = document.createElement('option'); o.value = o.textContent = p.name; el.pStart.append(o); }
    el.pStart.value = S.startPreset || '';
  }
  async function applyPreset(name) {
    const r = await app.applyPreset(name);
    if (!r) return;
    S = r.settings; render();
    applyView(r.view);
    toast('Layout: ' + name);
  }
  function applyView(v) {
    if (!v) return;
    if (A.applyView) A.applyView(v);
    if (v.tab && v.tab !== 'settings') A.showTab(v.tab); // keep Settings open when applying from here
  }

  // ---------- shortcuts ----------
  const KEYNAME = { Space: 'Space', Tab: 'Tab', Enter: 'Enter', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'",
    Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
    Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert' };
  function accelKey(code) {
    let m;
    if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
    if ((m = /^Digit(\d)$/.exec(code))) return m[1];
    if ((m = /^Numpad(\d)$/.exec(code))) return 'num' + m[1];
    if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code;
    return KEYNAME[code] || '';
  }
  let rec = null; // { id, kind, btn }
  function renderKeys() {
    el.hk.innerHTML = '<span class="hk-h">Action</span><span class="hk-h">In the app</span><span class="hk-h">Anywhere</span>';
    for (const a of HK.ACTIONS) {
      const name = document.createElement('span'); name.textContent = a.label;
      el.hk.append(name, keyBtn(a.id, 'app'), keyBtn(a.id, 'global'));
    }
  }
  function keyBtn(id, kind) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'hk-key' + (kind === 'global' ? ' global' : '');
    const k = S.hotkeys[kind][id];
    b.textContent = k ? HK.show(k) : '—';
    b.classList.toggle('empty', !k);
    if (kind === 'global' && k && (S.hotkeysFailed || []).includes(id)) { b.classList.add('bad'); b.title = 'Not working: another app already uses this key. Pick another one.'; }
    else b.title = 'Click, then press the new key';
    b.addEventListener('click', () => startRec(id, kind, b));
    return b;
  }
  function startRec(id, kind, btn) {
    stopRec();
    rec = { id, kind, btn };
    btn.classList.add('rec'); btn.textContent = 'Press a key…';
    document.body.classList.add('hk-recording');
    app.pauseHotkeys(true);
  }
  function stopRec(redraw = true) {
    if (!rec) return;
    rec = null;
    document.body.classList.remove('hk-recording');
    app.pauseHotkeys(false);
    if (redraw) renderKeys();
  }
  async function saveKey(id, kind, key) {
    const hk = JSON.parse(JSON.stringify(S.hotkeys));
    let moved = '';
    if (key) for (const [other, k] of Object.entries(hk[kind])) if (other !== id && k === key) { hk[kind][other] = ''; moved = HK.ACTIONS.find(a => a.id === other).label; }
    hk[kind][id] = key;
    stopRec(false);
    await set({ hotkeys: hk });
    if (moved) toast(`${HK.show(key)} was on "${moved}": removed there`);
    else if (kind === 'global' && key && (S.hotkeysFailed || []).includes(id)) toast(`${HK.show(key)} is taken by another app. Pick another key.`);
  }
  window.addEventListener('keydown', e => {
    if (!rec) return;
    e.preventDefault(); e.stopPropagation();
    if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return; // wait for the real key
    if (e.key === 'Escape') return stopRec();
    if (e.key === 'Backspace' || e.key === 'Delete') return saveKey(rec.id, rec.kind, '');
    if (rec.kind === 'app') {
      if (e.ctrlKey || e.altKey || e.metaKey) { rec.btn.textContent = 'No Ctrl / Alt here'; return; }
      const code = e.code.replace(/^Numpad(\d)$/, 'Digit$1');
      return saveKey(rec.id, 'app', (e.shiftKey ? 'Shift+' : '') + code);
    }
    const key = accelKey(e.code);
    if (!key) { rec.btn.textContent = 'Not that key'; return; }
    const fBig = /^F(1[3-9]|2[0-4])$/.test(key);
    if (!e.ctrlKey && !e.altKey && !fBig) { rec.btn.textContent = 'Add Ctrl or Alt'; return; }
    const accel = [e.ctrlKey && 'CommandOrControl', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+');
    saveKey(rec.id, 'global', accel);
  }, true);
  document.addEventListener('pointerdown', e => { if (rec && !e.target.closest('.hk-key')) stopRec(); });
  window.addEventListener('blur', () => stopRec());

  // ---------- events ----------
  el.pSave.addEventListener('click', async () => {
    const name = el.pName.value.trim();
    if (!name) { el.pName.focus(); toast('Type a name for the preset'); return; }
    const exists = S.presets.some(p => p.name === name);
    const view = { ...(A.getView ? A.getView() : {}), tab: localStorage.getItem('sf6ov:tab') || 'match' };
    const r = await app.savePreset(name, view);
    if (r) { S = r; render(); el.pName.value = ''; toast((exists ? 'Updated: ' : 'Saved: ') + name); }
  });
  el.pName.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.pSave.click(); } });
  el.pStart.addEventListener('change', () => set({ startPreset: el.pStart.value }));
  el.top.addEventListener('change', () => set({ alwaysOnTop: el.top.checked }));
  el.login.addEventListener('change', () => set({ openAtLogin: el.login.checked }));
  el.zoom.addEventListener('change', () => set({ zoom: Number(el.zoom.value) }));
  el.hkReset.addEventListener('click', async () => { if (confirm('Put every shortcut back to its default key?')) { await set({ hotkeys: HK.defaults() }); toast('Shortcuts reset'); } });
  el.auto.addEventListener('change', () => set({ autoUpdate: el.auto.checked }));
  el.check.addEventListener('click', async () => {
    el.check.disabled = true; el.updMsg.textContent = 'Checking…';
    const r = await app.checkUpdate().catch(() => null);
    el.check.disabled = false;
    el.updMsg.textContent = !r ? 'Could not check.' : r.status === 'latest' ? 'You have the latest version.'
      : r.status === 'available' ? `Version ${r.version} is out: see the bar at the top.` : 'Could not check: ' + (r.error || 'try again later') + '.';
  });

  // ---------- start ----------
  app.getSettings().then(async s => {
    S = s; render();
    const v = await app.startupView(); // the start-up preset's columns and tab
    applyView(v);
  });
})();
