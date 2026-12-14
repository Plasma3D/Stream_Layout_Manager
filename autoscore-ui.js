/* OBS tab: one OBS WebSocket connection for
   - scene buttons (live scene marked, follows OBS when you switch there),
   - auto score (samples the game source ~4x a second, feeds the tracker, adds games
     through the same path as the +1 buttons),
   - auto switch (set over -> break scene, next fight -> game scene). */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const KEY = 'sf6ov:auto';
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { cfg = {}; }
  const save = () => localStorage.setItem(KEY, JSON.stringify(cfg));

  const el = { hlBtn: $('#hlBtn'), hlPlay: $('#hlPlay'), hlCount: $('#hlCount'), hlAuto: $('#hlAuto'), rpBtn: $('#rpBtn'), rpSpeed: $('#rpSpeed'), rpScene: $('#rpScene'), rpInput: $('#rpInput'), rpSetup: $('#rpSetup'),
    on: $('#autoOn'), url: $('#autoUrl'), pass: $('#autoPass'), src: $('#autoSource'), btn: $('#autoConnect'), status: $('#autoStatus'),
    hp1: $('#arHp1'), hp2: $('#arHp2'), rounds: $('#arRounds'), bar: $('#autoBar'), msg: $('#autoMsg'), btns: $('#autoBtns'),
    grid: $('#sceneGrid'), pill: $('#obsPill'), asOn: $('#asOn'), asBreak: $('#asBreak'), asGame: $('#asGame'), conn: $('#obsConn'), trans: $('#transOn'), transPlay: $('#transPlay') };
  // on a phone, OBS runs on the PC this page came from
  const defUrl = document.body.classList.contains('remote') ? `ws://${location.hostname}:4455` : 'ws://127.0.0.1:4455';
  el.url.value = cfg.url || defUrl;
  el.pass.value = cfg.pass || '';
  el.on.checked = !!cfg.on;
  el.asOn.checked = !!cfg.asOn;
  el.trans.checked = !!cfg.trans;
  el.rpSpeed.value = String(cfg.rpSpeed || 100);
  el.hlAuto.checked = !!cfg.hlAuto;

  // auto score / auto switch read SF6's HUD: off for every other game
  const autoGame = () => Games.byId(Sync.state.game).auto === true;
  const side = i => (i === 0 ? 'p1' : 'p2');
  const nameOf = p => (Sync.state[p] && Sync.state[p].name) || p.toUpperCase();
  function status(text, kind = '') { el.status.textContent = text; el.status.className = 'auto-pill ' + kind; }
  function pill(text, kind) { el.pill.className = 'pill obs-pill ' + (kind || ''); el.pill.lastElementChild.textContent = text; }

  // ---------- notice bar (undo / ask) ----------
  let barT;
  function bar(msg, buttons, ms) {
    el.msg.textContent = msg; el.btns.innerHTML = '';
    for (const [label, fn, cls] of buttons) {
      const b = document.createElement('button'); b.className = 'btn sm ' + (cls || 'ghost'); b.textContent = label;
      b.addEventListener('click', () => { hideBar(); fn && fn(); });
      el.btns.append(b);
    }
    el.bar.hidden = false;
    clearTimeout(barT); if (ms) barT = setTimeout(hideBar, ms);
  }
  function hideBar() { el.bar.hidden = true; clearTimeout(barT); }

  // short chime when auto score adds a game (or needs an answer), so a wrong point gets noticed
  let ac;
  function chime(ask) {
    if (!window.SF6Actions.pref('sound')) return;
    try {
      ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume();
      const t0 = ac.currentTime;
      (ask ? [660, 520] : [660, 990]).forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = t0 + i * 0.12;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.3);
      });
    } catch { }
  }

  // +1 game; if that wins the set and auto switch is on, go to the break scene
  let switchT;
  function addGame(p) {
    const s = Sync.state, firstTo = Math.ceil((Number(s.bestOf) || 0) / 2);
    const setOver = firstTo > 0 && (Number(s[p].score) || 0) + 1 >= firstTo;
    window.SF6Actions.addScore(p, 1);
    if (setOver && autoGame() && el.asOn.checked && el.asBreak.value && !(el.hlAuto.checked && hl.length)) {
      clearTimeout(switchT);
      switchT = setTimeout(() => setScene(el.asBreak.value, 'Auto: set over → '), 5000);
    }
  }

  // ---------- tracker ----------
  const tracker = AutoScore.createTracker({
    onRound() { renderRounds(); },
    onGame(i) {
      const p = side(i); addGame(p); renderRounds(); chime(false);
      bar(`Auto: ${nameOf(p)} won the game (+1)`, [['Undo', () => { clearTimeout(switchT); window.SF6Actions.addScore(p, -1); }]], 10000);
    },
    onUnsure(w) {
      renderRounds(); chime(true);
      bar(`A game ended at ${w[0]}–${w[1]} in rounds and the winner was not visible. Who won?`, [
        [nameOf('p1'), () => addGame('p1'), 'primary'], [nameOf('p2'), () => addGame('p2'), 'primary'], ['Nobody', null]]);
    },
    onFight() {
      // a fight started: leave the break scene if we are on it
      if (autoGame() && el.asOn.checked && el.asGame.value && current && current === el.asBreak.value && current !== el.asGame.value) {
        clearTimeout(switchT); setScene(el.asGame.value, 'Auto: fight started → ');
      }
    },
  });
  function renderRounds() { el.rounds.textContent = `${tracker.state.wins[0]} – ${tracker.state.wins[1]}`; }

  // ---------- scenes ----------
  let scenes = [], current = '';
  function renderScenes() {
    if (!obs) { el.grid.innerHTML = '<p class="hint">Connect to OBS below to see your scenes.</p>'; return; }
    if (!scenes.length) { el.grid.innerHTML = '<p class="hint">OBS has no scenes.</p>'; return; }
    el.grid.innerHTML = '';
    scenes.forEach((name, i) => {
      const b = document.createElement('button');
      b.className = 'scene-btn' + (name === current ? ' live' : '');
      b.title = 'Switch OBS to ' + name; b.dataset.scene = name;
      const t = document.createElement('span'); t.textContent = name; b.append(t);
      if (i < 8 && document.body.classList.contains('app')) { const k = document.createElement('kbd'); k.textContent = 'F' + (i + 1); b.append(k); }
      b.addEventListener('click', () => setScene(name));
      el.grid.append(b);
    });
    for (const sel of [el.asBreak, el.asGame, el.rpScene]) {
      const want = sel === el.asBreak ? cfg.asBreak : sel === el.asGame ? cfg.asGame : cfg.rpScene;
      sel.innerHTML = '<option value="">Pick scene…</option>';
      for (const n of scenes) { const o = document.createElement('option'); o.value = o.textContent = n; sel.append(o); }
      if (want && scenes.includes(want)) sel.value = want;
    }
  }
  async function loadScenes() {
    const r = await obs.call('GetSceneList');
    // OBS lists scenes bottom-up; show them in the same order as the OBS Scenes dock
    scenes = (r.scenes || []).slice().sort((a, b) => b.sceneIndex - a.sceneIndex).map(s => s.sceneName);
    current = r.currentProgramSceneName || '';
    renderScenes();
  }
  // logo transition (transition.html): covers the screen at ~760 ms, so switch at 800 ms
  const TRANS_COVER_MS = 800;
  const playTransition = () => Sync.update({ cmd: { name: 'transition', id: Date.now() } });
  let switching = false;
  async function setScene(name, why) {
    if (!obs || !name || switching) return;
    const b = [...el.grid.querySelectorAll('.scene-btn')].find(x => x.dataset.scene === name);
    b && b.classList.add('busy');
    try {
      if (el.trans.checked && name !== current) {
        switching = true; playTransition();
        await new Promise(r => setTimeout(r, TRANS_COVER_MS));
      }
      await obs.call('SetCurrentProgramScene', { sceneName: name });
      current = name; renderScenes();
      if (why) bar(why + name, [['OK', null]], 5000);
    } catch (e) { b && b.classList.remove('busy'); bar('OBS: ' + e.message, [['OK', null]], 6000); }
    finally { switching = false; }
  }
  function sceneByNumber(n) { const name = scenes[n - 1]; if (name) setScene(name); }

  // ---------- instant replay ----------
  // OBS's Replay Buffer keeps the last seconds; Save writes them to a file, a media source on
  // the replay scene plays that file, and when it ends we switch back to the scene we came from.
  let rp = null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const waiters = new Set();
  function waitEvent(type, ms) {
    return new Promise(res => { const w = { type, res }; waiters.add(w); setTimeout(() => { if (waiters.delete(w)) res(null); }, ms); });
  }
  function rpEvent(type, d) {
    for (const w of [...waiters]) if (w.type === type) { waiters.delete(w); w.res(d); }
    // a clip ended (ignore one that comes right after loading the next file: that's the old one)
    if (type === 'MediaInputPlaybackEnded' && rp && d.inputName === rp.input && Date.now() - (rp.at || 0) > 800) nextClip(rp, rp.clip);
  }
  async function endReplay() {
    if (!rp) return;
    const r = rp; rp = null; clearTimeout(r.t);
    el.rpBtn.classList.remove('live'); el.hlPlay.classList.remove('live'); renderHl();
    Sync.update({ replay: { caption: '' } });
    if (current === r.scene && r.back) await setScene(r.back);
  }
  // OBS connected, replay scene and clip source picked, replay buffer running (the first press only starts it)
  function canPlay() {
    if (!obs) { bar('Instant replay needs OBS connected (OBS tab → Connection).', [['OK', null]], 6000); return false; }
    if (!el.rpScene.value || !el.rpInput.value) { bar('Pick the replay scene and clip source first (OBS tab → Instant replay), or click "Set up the replay scene for me".', [['Show me', () => window.SF6Actions.showTab && window.SF6Actions.showTab('obs')], ['OK', null]], 9000); return false; }
    return true;
  }
  async function bufferOn() {
    if (!obs) { bar('Instant replay needs OBS connected (OBS tab → Connection).', [['OK', null]], 6000); return false; }
    let buf;
    try { buf = await obs.call('GetReplayBufferStatus'); }
    catch { bar('Turn on the Replay Buffer in OBS: Settings → Output → Replay Buffer → Enable (20 s is good), then press again.', [['OK', null]], 12000); return false; }
    if (buf.outputActive) return true;
    try { await obs.call('StartReplayBuffer'); } catch (e) { bar('OBS: ' + e.message, [['OK', null]], 8000); return false; }
    bar('Replay buffer started: OBS now keeps the last seconds. Press again after the next highlight.', [['OK', null]], 8000);
    return false;
  }
  // the set a clip belongs to: <day event>/<round - players>
  function setFolders() {
    const s = Sync.state, d = new Date(), z = n => String(n).padStart(2, '0');
    return [`${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${s.event || 'Stream'}`, `${s.round || 'Set'} - ${(s.p1 && s.p1.name) || 'P1'} vs ${(s.p2 && s.p2.name) || 'P2'}`];
  }
  // save the last seconds; the file goes to its set's folder (moved, never deleted)
  // → a clip: { path, url (preview, '' when OBS is on another PC), inS, outS (0 = to the end), speed (0 = Speed above), caption }
  async function saveClip(kind) {
    const saved = waitEvent('ReplayBufferSaved', 8000);
    await obs.call('SaveReplayBuffer');
    let path = ((await saved) || {}).savedReplayPath, url = '';
    if (!path) path = (await obs.call('GetLastReplayBufferReplay')).savedReplayPath;
    try {
      const r = await fetch('/api/clip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, kind, folders: setFolders() }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.path) { path = j.path; url = j.url || ''; }
    } catch { } // OBS on another PC: it stays where OBS saved it
    return { path, url, inS: 0, outS: 0, dur: 0, speed: 0, caption: '' };
  }
  const speedOf = c => Number(c.speed) || Number(el.rpSpeed.value) || 100;
  // play clips one after another on the replay scene, then go to `then` (or back where we were)
  async function playClips(clips, then) {
    const r = rp = { scene: el.rpScene.value, input: el.rpInput.value, queue: clips.slice(1), back: then || (current !== el.rpScene.value ? current : '') };
    await loadClip(r, clips[0], true);
  }
  async function loadClip(r, c, first) {
    clearTimeout(r.t); r.clip = c; r.at = Date.now();
    const speed = speedOf(c);
    Sync.update({ replay: { slow: speed < 100, caption: c.caption || '' } });
    await obs.call('SetInputSettings', { inputName: r.input, inputSettings: {
      is_local_file: true, local_file: c.path, looping: false, restart_on_activate: true, close_when_inactive: true, speed_percent: speed } });
    if (first) await setScene(r.scene);
    if (rp !== r) return;
    await obs.call('TriggerMediaInputAction', { inputName: r.input, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART' }).catch(() => { });
    // trimmed: start at the in point, move on at the out point (the file itself is never cut)
    const inS = Number(c.inS) || 0, outS = Number(c.outS) || 0;
    if (inS > 0.05) { await sleep(150); await obs.call('SetMediaInputCursor', { inputName: r.input, mediaCursor: Math.round(inS * 1000) }).catch(() => { }); }
    if (outS > inS) { r.t = setTimeout(() => nextClip(r, c), (outS - inS) * 1000 * 100 / speed + 250); return; }
    // to the end: OBS says when it ended; backup in case it never does
    setTimeout(async () => {
      let ms = 30000;
      try { const m = await obs.call('GetMediaInputStatus', { inputName: r.input }); if (m.mediaDuration > 0) ms = (m.mediaDuration - (m.mediaCursor || 0)) * 100 / speed; } catch { }
      if (rp === r && r.clip === c) { clearTimeout(r.t); r.t = setTimeout(() => nextClip(r, c), ms + 3000); }
    }, 1500);
  }
  // move on from clip c (only if it is still the one playing: out-point timer and "ended" can both come)
  function nextClip(r, c) {
    if (rp !== r || (c && r.clip !== c)) return;
    if (r.queue.length) loadClip(r, r.queue.shift(), false).catch(() => endReplay());
    else endReplay();
  }
  async function replay() {
    if (rp) return endReplay(); // pressed again while it plays: go back now
    if (!canPlay() || !(await bufferOn())) return;
    el.rpBtn.classList.add('busy');
    try {
      const clip = await saveClip('replay');
      el.rpBtn.classList.add('live');
      await playClips([clip]);
    } catch (e) {
      rp = null; el.rpBtn.classList.remove('live');
      bar('Replay: ' + e.message, [['OK', null]], 8000);
    } finally { el.rpBtn.classList.remove('busy'); }
  }

  // ---------- highlights: saved now, played later (by hand or when the set ends) ----------
  let hl = [], hlT = 0, hlNo = 0;
  function renderHl() {
    const n = hl.length;
    el.hlCount.textContent = n ? `${n} saved for this set` : '';
    el.hlPlay.textContent = rp && el.hlPlay.classList.contains('live') ? '■ Stop highlights' : n ? `▶ Highlights (${n})` : '▶ Highlights';
    el.hlPlay.disabled = !n && !el.hlPlay.classList.contains('live');
    if (window.SLMReview) window.SLMReview.refresh();
  }
  async function saveHighlight() {
    if (!(await bufferOn())) return;
    el.hlBtn.classList.add('busy');
    try {
      const c = await saveClip('highlight'); c.n = ++hlNo; hl.push(c); renderHl();
      if (window.SLMTwitch) window.SLMTwitch.marker(`Highlight ${c.n}: ${setFolders()[1]}`);
      window.SF6Actions.toast(`Highlight ${hl.length} saved` + (el.hlAuto.checked ? ': it plays when the set ends' : ''));
    } catch (e) { bar('Highlight: ' + e.message, [['OK', null]], 8000); }
    finally { el.hlBtn.classList.remove('busy'); }
  }
  async function playHighlights(atSetEnd) {
    clearTimeout(hlT); hlT = 0;
    if (rp) return endReplay(); // pressed again while they play: stop
    if (!hl.length) return bar('No highlights saved yet. Press Save highlight (K) right after a big moment.', [['OK', null]], 6000);
    if (!canPlay()) return;
    // review open: at the set end its edits play; by hand (hotkey) the last applied version plays
    if (window.SLMReview) { if (atSetEnd === true) window.SLMReview.commit(); else window.SLMReview.drop(); }
    const list = hl; hl = [];
    // at the end of a set with auto switch on: highlights, then the break scene
    const then = atSetEnd === true && autoGame() && el.asOn.checked && el.asBreak.value ? el.asBreak.value : '';
    el.hlPlay.classList.add('live'); renderHl();
    try { await playClips(list, then); renderHl(); }
    catch (e) { rp = null; hl = list.concat(hl); el.hlPlay.classList.remove('live'); renderHl(); bar('Highlights: ' + e.message, [['OK', null]], 8000); }
  }
  // the set just ended (a score reached first-to): play them a few seconds later, unless the point is undone
  let lastSc = null;
  Sync.on(s => {
    const ft = Math.ceil((Number(s.bestOf) || 0) / 2), sc = [Number(s.p1 && s.p1.score) || 0, Number(s.p2 && s.p2.score) || 0];
    const was = lastSc; lastSc = sc;
    if (!was || !ft || !el.hlAuto.checked || !hl.length || hlT || rp) return;
    if (Math.max(...sc) >= ft && Math.max(...was) < ft) {
      hlT = setTimeout(() => {
        hlT = 0;
        const now = [Number(Sync.state.p1.score) || 0, Number(Sync.state.p2.score) || 0];
        if (Math.max(...now) < ft && now[0] + now[1] > 0) return; // undone (Next set resets to 0-0: still play)
        playHighlights(true);
      }, 3000);
    }
  });
  // Next set: highlights nobody played stay in the set's folder, the list starts empty
  function highlightsNextSet() {
    if (hlT || rp || !hl.length) return;
    window.SF6Actions.toast(`${hl.length} unplayed highlight${hl.length > 1 ? 's' : ''} kept in the set's folder`);
    hl = []; hlNo = 0; renderHl();
  }
  // one click: an "Instant Replay" scene with the clip (in the screen's hole), the replay screen on top,
  // and the logo transition source if one is already in OBS
  async function setupReplay(quiet) {
    if (!obs) return bar('Connect to OBS first (OBS tab → Connection).', [['OK', null]], 6000);
    const scene = 'Instant Replay', clip = 'Replay clip', screen = 'Replay screen';
    const url = ($('#urlReplay') && $('#urlReplay').textContent) || 'http://localhost:3005/overlay.html?scene=replay';
    try {
      if (!scenes.includes(scene)) await obs.call('CreateScene', { sceneName: scene });
      const { inputs } = await obs.call('GetInputList');
      const has = n => inputs.some(i => i.inputName === n);
      const { sceneItems } = await obs.call('GetSceneItemList', { sceneName: scene });
      const inScene = n => sceneItems.some(i => i.sourceName === n);
      let clipId;
      if (!has(clip)) clipId = (await obs.call('CreateInput', { sceneName: scene, inputName: clip, inputKind: 'ffmpeg_source',
        inputSettings: { is_local_file: true, looping: false, restart_on_activate: true, close_when_inactive: true } })).sceneItemId;
      else if (!inScene(clip)) clipId = (await obs.call('CreateSceneItem', { sceneName: scene, sourceName: clip })).sceneItemId;
      const cv = canvasSize(), p = v => Math.round(v * cv.k);
      if (clipId) await obs.call('SetSceneItemTransform', { sceneName: scene, sceneItemId: clipId, sceneItemTransform: {
        positionX: p(352), positionY: p(214), boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsAlignment: 0, boundsWidth: p(1216), boundsHeight: p(684) } });
      if (!has(screen)) await obs.call('CreateInput', { sceneName: scene, inputName: screen, inputKind: 'browser_source', inputSettings: { url, width: cv.w, height: cv.h } });
      else if (!inScene(screen)) await obs.call('CreateSceneItem', { sceneName: scene, sourceName: screen });
      for (const i of inputs.filter(i => i.inputKind === 'browser_source')) {
        const s = (await obs.call('GetInputSettings', { inputName: i.inputName })).inputSettings || {};
        if (/transition\.html/.test(s.url || '') && !inScene(i.inputName)) { await obs.call('CreateSceneItem', { sceneName: scene, sourceName: i.inputName }); break; }
      }
      cfg.rpScene = scene; cfg.rpInput = clip; save();
      await loadScenes(); await loadInputs();
      if (quiet === true) return scene;
      bar('Added the "Instant Replay" scene. Turn on the Replay Buffer in OBS (Settings → Output) and press Replay.', [['OK', null]], 10000);
    } catch (e) { if (quiet === true) throw e; bar('OBS: ' + e.message, [['OK', null]], 8000); }
  }

  // ---------- OBS canvas size ----------
  // 16:9 canvases the overlays support; the panel and editor show sizes for it
  const RES_W = { 720: 1280, 1080: 1920, 1440: 2560, 2160: 3840 };
  async function readCanvas() {
    try {
      const v = await obs.call('GetVideoSettings');
      const w = v.baseWidth, h = v.baseHeight;
      if (RES_W[h] === w && Number(Sync.state.res || 1080) !== h) Sync.update({ res: h });
      return { w, h };
    } catch { return null; }
  }
  const canvasSize = () => { const h = RES_W[Sync.state.res] ? Number(Sync.state.res) : 1080; return { w: RES_W[h], h, k: h / 1080 }; };

  // ---------- one click: the whole OBS setup ----------
  // A scene per screen (the panel's Overlay URLs: your names, removed screens left out, your own screens
  // included), its browser source, the game capture under the in-game overlay, the logo transition on top
  // of every scene, OBS's transition set to Cut, and auto switch / replay pointed at the new scenes.
  // Scenes and sources that already exist are reused, so it is safe to run again.
  function screenList() {
    const out = [];
    for (const row of document.querySelectorAll('.obs-urls > div, #urlExtra > div')) {
      const code = row.querySelector('code'), sp = row.querySelector('span');
      if (!code || !sp || !code.textContent || row.id === 'urlExtra') continue;
      if (code.id === 'urlTrans' || getComputedStyle(row).display === 'none') continue;
      if (row.closest('#bkScreenList')) continue;
      out.push({ name: sp.textContent.trim(), url: code.textContent.trim(), key: code.id || 'extra' });
    }
    return out;
  }
  const CAPTURE_KINDS = ['game_capture', 'dshow_input', 'av_capture_input', 'window_capture', 'monitor_capture', 'v4l2_input'];
  async function setupObs() {
    if (!obs) return bar('Connect to OBS first (below, under Connection).', [['OK', null]], 6000);
    const list = screenList();
    const transUrl = ($('#urlTrans') && $('#urlTrans').textContent) || 'http://localhost:3005/transition.html';
    const made = [], kept = [];
    try {
      const real = await readCanvas();
      const cv = canvasSize(), p = v => Math.round(v * cv.k);
      const odd = real && !(RES_W[real.h] === real.w); // not 16:9 720p/1080p/1440p/4K
      const sceneNames = () => obs.call('GetSceneList').then(r => (r.scenes || []).map(s => s.sceneName));
      let have = await sceneNames();
      let { inputs } = await obs.call('GetInputList');
      const urlOf = {};
      for (const i of inputs.filter(i => i.inputKind === 'browser_source')) {
        try { urlOf[i.inputName] = ((await obs.call('GetInputSettings', { inputName: i.inputName })).inputSettings || {}).url || ''; } catch { }
      }
      const taken = n => inputs.some(i => i.inputName === n) || have.includes(n);
      const freeName = base => { let n = base, k = 2; while (taken(n)) n = base + ' ' + k++; return n; };
      // the logo transition source (one, shared by every scene)
      let trans = Object.keys(urlOf).find(n => /transition\.html/.test(urlOf[n]));
      const ensureScene = async name => { if (!have.includes(name)) { await obs.call('CreateScene', { sceneName: name }); have.push(name); made.push(name); } else kept.push(name); };
      const itemsOf = async scene => (await obs.call('GetSceneItemList', { sceneName: scene })).sceneItems || [];
      // a browser source showing url in scene: reuse one already there (same URL), or one of the same name, or make it
      const ensureBrowser = async (scene, name, url) => {
        const items = await itemsOf(scene);
        if (items.some(i => urlOf[i.sourceName] === url)) return;
        const existing = Object.keys(urlOf).find(n => urlOf[n] === url);
        if (existing) { await obs.call('CreateSceneItem', { sceneName: scene, sourceName: existing }); return; }
        const inputName = freeName(name);
        await obs.call('CreateInput', { sceneName: scene, inputName, inputKind: 'browser_source', inputSettings: { url, width: cv.w, height: cv.h } });
        inputs.push({ inputName, inputKind: 'browser_source' }); urlOf[inputName] = url;
      };
      let gameScene = '', breakScene = '';
      for (const s of list) {
        if (s.key === 'urlReplay') { // the replay scene has its own setup (clip in the hole + replay screen)
          const sc = await setupReplay(true); if (sc) (have.includes(sc) ? kept : made).push(sc);
          have = await sceneNames(); ({ inputs } = await obs.call('GetInputList'));
          continue;
        }
        await ensureScene(s.name);
        await ensureBrowser(s.name, s.name + ' overlay', s.url);
        if (s.key === 'urlGame') {
          gameScene = s.name;
          // the game under the overlay: a capture source you already have, else a new Game Capture
          const items = await itemsOf(s.name);
          if (!items.some(i => CAPTURE_KINDS.includes(i.inputKind) || CAPTURE_KINDS.includes((inputs.find(x => x.inputName === i.sourceName) || {}).inputKind))) {
            const cap = inputs.find(i => CAPTURE_KINDS.includes(i.inputKind));
            let id;
            try {
              if (cap) id = (await obs.call('CreateSceneItem', { sceneName: s.name, sourceName: cap.inputName })).sceneItemId;
              else {
                const inputName = freeName('Game capture');
                id = (await obs.call('CreateInput', { sceneName: s.name, inputName, inputKind: 'game_capture', inputSettings: { capture_mode: 'any_fullscreen' } })).sceneItemId;
                inputs.push({ inputName, inputKind: 'game_capture' });
              }
              if (id) await obs.call('SetSceneItemIndex', { sceneName: s.name, sceneItemId: id, sceneItemIndex: 0 });
            } catch { } // no game capture on this system: add your capture source by hand
          }
        }
        if (s.key === 'urlBreak') breakScene = s.name;
      }
      // the logo transition on top of every scene it made or kept
      if (!trans) {
        const firstScene = made[0] || kept[0];
        if (firstScene) { trans = freeName('Logo transition'); await obs.call('CreateInput', { sceneName: firstScene, inputName: trans, inputKind: 'browser_source', inputSettings: { url: transUrl, width: cv.w, height: cv.h } }); urlOf[trans] = transUrl; }
      }
      if (trans) for (const sc of [...new Set([...made, ...kept])]) {
        const items = await itemsOf(sc);
        if (!items.some(i => i.sourceName === trans)) await obs.call('CreateSceneItem', { sceneName: sc, sourceName: trans });
        else { // already there: make sure it is on top
          const it = items.find(i => i.sourceName === trans);
          if (it && it.sceneItemIndex !== items.length - 1) await obs.call('SetSceneItemIndex', { sceneName: sc, sceneItemId: it.sceneItemId, sceneItemIndex: items.length - 1 });
        }
      }
      // OBS's own transition: Cut (the logo covers the change)
      try {
        const t = await obs.call('GetSceneTransitionList');
        const cut = (t.transitions || []).find(x => x.transitionKind === 'cut_transition');
        if (cut && t.currentSceneTransitionName !== cut.transitionName) await obs.call('SetCurrentSceneTransition', { transitionName: cut.transitionName });
      } catch { }
      el.trans.checked = cfg.trans = true;
      if (gameScene && !cfg.asGame) cfg.asGame = gameScene;
      if (breakScene && !cfg.asBreak) cfg.asBreak = breakScene;
      save();
      await loadScenes(); await loadInputs();
      const cams = list.filter(s => s.key === 'urlCasters' || s.key === 'urlPlaycam').map(s => s.name);
      bar(`OBS is set up: ${made.length} new scene${made.length === 1 ? '' : 's'}${made.length ? ' (' + made.join(', ') + ')' : ''}${kept.length ? ', ' + kept.length + ' updated' : ''}, logo transition on every scene.` +
        (cams.length ? ` Put your camera under the overlay in ${cams.join(' and ')}: ${p(352)}, ${p(214)}, size ${p(1216)} × ${p(684)}.` : '') +
        (odd ? ` Your OBS canvas is ${real.w} × ${real.h}: the overlays are made for 16:9 (1280 × 720, 1920 × 1080, 2560 × 1440 or 3840 × 2160).` : ` Sources are ${cv.w} × ${cv.h} (your OBS canvas).`), [['OK', null]], 20000);
    } catch (e) { bar('OBS setup stopped: ' + e.message + (made.length ? ' (made so far: ' + made.join(', ') + ')' : ''), [['OK', null]], 12000); }
  }
  function askSetupObs() {
    if (!obs) return bar('Connect to OBS first (below, under Connection).', [['OK', null]], 6000);
    const names = screenList().map(s => s.key === 'urlReplay' ? 'Instant Replay' : s.name);
    bar(`Add these scenes to OBS, each with its overlay and the logo transition: ${names.join(', ')}? Your own scenes and sources stay as they are.`, [['Set up OBS', setupObs, 'primary'], ['Cancel', null]]);
  }

  // media sources, for the replay clip picker
  async function loadInputs() {
    const { inputs } = await obs.call('GetInputList');
    const media = inputs.filter(i => i.inputKind === 'ffmpeg_source' || i.inputKind === 'vlc_source');
    el.rpInput.innerHTML = '<option value="">' + (media.length ? 'Pick media source…' : 'No media source yet') + '</option>';
    for (const i of media) { const o = document.createElement('option'); o.value = o.textContent = i.inputName; el.rpInput.append(o); }
    if (cfg.rpInput && media.some(i => i.inputName === cfg.rpInput)) el.rpInput.value = cfg.rpInput;
    return inputs;
  }

  // ---------- OBS connection (stays up while the panel is open) ----------
  let obs = null, loopId = 0, retryT;
  // desktop app, Settings → "Connect to OBS when the app opens" (browser / phone: only after a first manual connect)
  const autoConn = () => document.body.classList.contains('app') && window.SF6Actions.pref('obsAuto');
  function scheduleRetry() { clearTimeout(retryT); if (cfg.conn || el.on.checked || autoConn()) retryT = setTimeout(() => connect(true), 5000); }
  async function connect(quiet) {
    clearTimeout(retryT);
    cfg.url = el.url.value.trim() || defUrl; cfg.pass = el.pass.value; save();
    if (obs) { obs.onclose = null; obs.close(); obs = null; }
    pill('OBS…', ''); if (el.on.checked) status('Connecting…', 'warn');
    try {
      obs = await AutoScore.connectObs(cfg.url, cfg.pass);
    } catch (e) {
      pill('OBS off', 'err'); if (el.on.checked) status('No OBS', 'err');
      renderScenes();
      if (!quiet) { bar(e.message, [['OK', null]], 8000); el.conn.open = true; }
      scheduleRetry();
      return;
    }
    cfg.conn = true; save();
    pill('OBS', 'on'); el.conn.open = false;
    obs.onclose = () => { obs = null; loopId++; rp = null; el.rpBtn.classList.remove('live'); el.hlPlay.classList.remove('live'); renderHl(); pill('OBS off', 'err'); status(el.on.checked ? 'OBS closed' : 'Off', el.on.checked ? 'err' : ''); renderScenes(); scheduleRetry(); if (window.SLMChannels) window.SLMChannels.closed(); };
    obs.onevent = (type, d) => {
      if (type === 'CurrentProgramSceneChanged') { current = d.sceneName; renderScenes(); }
      else if (type === 'InputCreated' || type === 'InputRemoved' || type === 'InputNameChanged') loadInputs().catch(() => { });
      rpEvent(type, d);
      if (window.SLMChannels) window.SLMChannels.event(type, d);
      if (type === 'SceneListChanged' || type === 'SceneNameChanged' || type === 'SceneCreated' || type === 'SceneRemoved') loadScenes().catch(() => { });
    };
    try {
      await loadScenes();
      readCanvas();
      const inputs = await loadInputs();
      el.src.innerHTML = '<option value="">Pick your game capture…</option>';
      for (const inp of inputs) { const o = document.createElement('option'); o.value = o.textContent = inp.inputName; el.src.append(o); }
      if (cfg.source && inputs.some(i => i.inputName === cfg.source)) el.src.value = cfg.source;
      else { // best guess: a game / capture-card source
        const g = inputs.find(i => /game_capture|dshow|av_capture|decklink|window_capture/.test(i.inputKind));
        if (g) { el.src.value = g.inputName; cfg.source = g.inputName; save(); }
      }
    } catch (e) { status('OBS error', 'err'); return; }
    if (!quiet) bar('Connected to OBS', [['OK', null]], 2500);
    if (window.SLMChannels) window.SLMChannels.connected();
    if (window.SLMSoon) window.SLMSoon.loadScenes();
    start();
  }
  function start() {
    const id = ++loopId;
    if (!autoGame()) return status('SF6 only', '');
    if (!el.on.checked) return status(obs ? 'Paused' : 'Off', obs ? 'warn' : '');
    if (!obs) return status('Not connected', '');
    if (!el.src.value) return status('Pick a source', 'warn');
    status('Watching', 'ok');
    (async function loop() {
      while (id === loopId && obs && el.on.checked && autoGame()) {
        const t0 = performance.now();
        try {
          const s = await AutoScore.grab(obs, el.src.value);
          tracker.feed(s);
          el.hp1.textContent = s.hud ? Math.round(s.hp[0] * 100) + '%' : '–';
          el.hp2.textContent = s.hud ? Math.round(s.hp[1] * 100) + '%' : '–';
          status(s.hud ? 'Watching · fight' : 'Watching', 'ok');
        } catch (e) {
          if (id !== loopId) return;
          status('Source error', 'err'); el.hp1.textContent = el.hp2.textContent = '–';
          await new Promise(r => setTimeout(r, 1500));
        }
        await new Promise(r => setTimeout(r, Math.max(0, 250 - (performance.now() - t0))));
      }
    })();
  }

  el.btn.addEventListener('click', () => connect(false));
  el.on.addEventListener('change', () => {
    cfg.on = el.on.checked; save();
    if (cfg.on) { tracker.reset(); renderRounds(); obs ? start() : connect(false); }
    else { loopId++; status(obs ? 'Paused' : 'Off', obs ? 'warn' : ''); }
  });
  el.src.addEventListener('change', () => { cfg.source = el.src.value; save(); tracker.reset(); renderRounds(); start(); });
  el.asOn.addEventListener('change', () => {
    cfg.asOn = el.asOn.checked; save();
    if (cfg.asOn && !el.on.checked) bar('Auto switch needs Auto score on to see the fights.', [['Turn it on', () => { el.on.checked = true; el.on.dispatchEvent(new Event('change')); }, 'primary'], ['Later', null]]);
  });
  el.asBreak.addEventListener('change', () => { cfg.asBreak = el.asBreak.value; save(); });
  el.asGame.addEventListener('change', () => { cfg.asGame = el.asGame.value; save(); });
  el.trans.addEventListener('change', () => { cfg.trans = el.trans.checked; save(); });
  el.transPlay.addEventListener('click', playTransition);
  el.rpBtn.addEventListener('click', replay);
  el.hlBtn.addEventListener('click', saveHighlight);
  el.hlPlay.addEventListener('click', () => { if (rp) return endReplay(); if (window.SLMReview && hl.length) window.SLMReview.open(); else playHighlights(false); });
  el.hlAuto.addEventListener('change', () => { cfg.hlAuto = el.hlAuto.checked; save(); });
  el.rpSetup.addEventListener('click', setupReplay);
  $('#obsSetup').addEventListener('click', askSetupObs);
  el.rpSpeed.addEventListener('change', () => { cfg.rpSpeed = Number(el.rpSpeed.value); save(); });
  el.rpScene.addEventListener('change', () => { cfg.rpScene = el.rpScene.value; save(); });
  el.rpInput.addEventListener('change', () => { cfg.rpInput = el.rpInput.value; save(); });
  for (const i of [el.url, el.pass]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); connect(false); } });
  el.pill.addEventListener('click', () => window.SF6Actions.showTab && window.SF6Actions.showTab('obs'));
  el.pill.style.cursor = 'pointer';

  // game changed in the panel (or on the phone): stop or restart watching
  let lastAuto = autoGame();
  Sync.on(() => { const a = autoGame(); if (a !== lastAuto) { lastAuto = a; tracker.reset(); renderRounds(); if (!a) clearTimeout(switchT); start(); } });

  window.SF6Actions.scene = sceneByNumber;
  window.SF6Actions.transition = playTransition;
  window.SF6Actions.replay = replay;
  window.SF6Actions.saveHighlight = saveHighlight;
  window.SF6Actions.playHighlights = () => playHighlights(false);
  window.SF6Actions.highlightsNextSet = highlightsNextSet;
  // the review panel (highlights-review.js) edits this list in place
  window.SF6Actions.highlights = { list: () => hl, set: l => { hl = l; renderHl(); }, play: () => playHighlights(false), speed: () => Number(el.rpSpeed.value) || 100, setName: () => setFolders()[1], playing: () => !!rp };
  // stream view (stream-view.js) reads the live OBS link and the program scene
  window.SF6Actions.obs = () => obs;
  window.SF6Actions.programScene = () => current;
  renderScenes();
  status(el.on.checked ? 'Connecting…' : 'Off', el.on.checked ? 'warn' : '');
  pill('OBS off', '');
  if (autoConn() || cfg.on) connect(true);
})();
