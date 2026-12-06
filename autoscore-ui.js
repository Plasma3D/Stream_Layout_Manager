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

  const el = { on: $('#autoOn'), url: $('#autoUrl'), pass: $('#autoPass'), src: $('#autoSource'), btn: $('#autoConnect'), status: $('#autoStatus'),
    hp1: $('#arHp1'), hp2: $('#arHp2'), rounds: $('#arRounds'), bar: $('#autoBar'), msg: $('#autoMsg'), btns: $('#autoBtns'),
    grid: $('#sceneGrid'), pill: $('#obsPill'), asOn: $('#asOn'), asBreak: $('#asBreak'), asGame: $('#asGame'), conn: $('#obsConn'), trans: $('#transOn'), transPlay: $('#transPlay') };
  // on a phone, OBS runs on the PC this page came from
  const defUrl = document.body.classList.contains('remote') ? `ws://${location.hostname}:4455` : 'ws://127.0.0.1:4455';
  el.url.value = cfg.url || defUrl;
  el.pass.value = cfg.pass || '';
  el.on.checked = !!cfg.on;
  el.asOn.checked = !!cfg.asOn;
  el.trans.checked = !!cfg.trans;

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

  // +1 game; if that wins the set and auto switch is on, go to the break scene
  let switchT;
  function addGame(p) {
    const s = Sync.state, firstTo = Math.ceil((Number(s.bestOf) || 0) / 2);
    const setOver = firstTo > 0 && (Number(s[p].score) || 0) + 1 >= firstTo;
    window.SF6Actions.addScore(p, 1);
    if (setOver && autoGame() && el.asOn.checked && el.asBreak.value) {
      clearTimeout(switchT);
      switchT = setTimeout(() => setScene(el.asBreak.value, 'Auto: set over → '), 5000);
    }
  }

  // ---------- tracker ----------
  const tracker = AutoScore.createTracker({
    onRound() { renderRounds(); },
    onGame(i) {
      const p = side(i); addGame(p); renderRounds();
      bar(`Auto: ${nameOf(p)} won the game (+1)`, [['Undo', () => { clearTimeout(switchT); window.SF6Actions.addScore(p, -1); }]], 10000);
    },
    onUnsure(w) {
      renderRounds();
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
    for (const sel of [el.asBreak, el.asGame]) {
      const want = sel === el.asBreak ? cfg.asBreak : cfg.asGame;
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

  // ---------- OBS connection (stays up while the panel is open) ----------
  let obs = null, loopId = 0, retryT;
  function scheduleRetry() { clearTimeout(retryT); if (cfg.conn || el.on.checked) retryT = setTimeout(() => connect(true), 5000); }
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
    obs.onclose = () => { obs = null; loopId++; pill('OBS off', 'err'); status(el.on.checked ? 'OBS closed' : 'Off', el.on.checked ? 'err' : ''); renderScenes(); scheduleRetry(); };
    obs.onevent = (type, d) => {
      if (type === 'CurrentProgramSceneChanged') { current = d.sceneName; renderScenes(); }
      else if (type === 'SceneListChanged' || type === 'SceneNameChanged' || type === 'SceneCreated' || type === 'SceneRemoved') loadScenes().catch(() => { });
    };
    try {
      await loadScenes();
      const { inputs } = await obs.call('GetInputList');
      el.src.innerHTML = '<option value="">Pick your game capture…</option>';
      for (const inp of inputs) { const o = document.createElement('option'); o.value = o.textContent = inp.inputName; el.src.append(o); }
      if (cfg.source && inputs.some(i => i.inputName === cfg.source)) el.src.value = cfg.source;
      else { // best guess: a game / capture-card source
        const g = inputs.find(i => /game_capture|dshow|av_capture|decklink|window_capture/.test(i.inputKind));
        if (g) { el.src.value = g.inputName; cfg.source = g.inputName; save(); }
      }
    } catch (e) { status('OBS error', 'err'); return; }
    if (!quiet) bar('Connected to OBS', [['OK', null]], 2500);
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
  for (const i of [el.url, el.pass]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); connect(false); } });
  el.pill.addEventListener('click', () => window.SF6Actions.showTab && window.SF6Actions.showTab('obs'));
  el.pill.style.cursor = 'pointer';

  // game changed in the panel (or on the phone): stop or restart watching
  let lastAuto = autoGame();
  Sync.on(() => { const a = autoGame(); if (a !== lastAuto) { lastAuto = a; tracker.reset(); renderRounds(); if (!a) clearTimeout(switchT); start(); } });

  window.SF6Actions.scene = sceneByNumber;
  window.SF6Actions.transition = playTransition;
  // stream view (stream-view.js) reads the live OBS link and the program scene
  window.SF6Actions.obs = () => obs;
  window.SF6Actions.programScene = () => current;
  renderScenes();
  status(el.on.checked ? 'Connecting…' : 'Off', el.on.checked ? 'warn' : '');
  pill('OBS off', '');
  if (cfg.conn || cfg.on) connect(true);
})();
