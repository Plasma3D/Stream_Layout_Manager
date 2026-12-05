/* Auto score panel: connects to OBS, samples the game source ~4x a second,
   feeds the tracker and adds games through the same path as the +1 buttons. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const KEY = 'sf6ov:auto';
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { cfg = {}; }
  const save = () => localStorage.setItem(KEY, JSON.stringify(cfg));

  const el = { on: $('#autoOn'), url: $('#autoUrl'), pass: $('#autoPass'), src: $('#autoSource'), btn: $('#autoConnect'), status: $('#autoStatus'),
    hp1: $('#arHp1'), hp2: $('#arHp2'), rounds: $('#arRounds'), bar: $('#autoBar'), msg: $('#autoMsg'), btns: $('#autoBtns') };
  el.url.value = cfg.url || 'ws://127.0.0.1:4455';
  el.pass.value = cfg.pass || '';
  el.on.checked = !!cfg.on;

  const side = i => (i === 0 ? 'p1' : 'p2');
  const nameOf = p => (Sync.state[p] && Sync.state[p].name) || p.toUpperCase();
  function status(text, kind = '') { el.status.textContent = text; el.status.className = 'auto-pill ' + kind; }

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
  const addGame = p => window.SF6Actions.addScore(p, 1);

  // ---------- tracker ----------
  const tracker = AutoScore.createTracker({
    onRound(i) { renderRounds(); },
    onGame(i) {
      const p = side(i); addGame(p); renderRounds();
      bar(`Auto: ${nameOf(p)} won the game (+1)`, [['Undo', () => window.SF6Actions.addScore(p, -1)]], 10000);
    },
    onUnsure(w) {
      renderRounds();
      bar(`A game ended at ${w[0]}–${w[1]} in rounds and the winner was not visible. Who won?`, [
        [nameOf('p1'), () => addGame('p1'), 'primary'], [nameOf('p2'), () => addGame('p2'), 'primary'], ['Nobody', null]]);
    },
  });
  function renderRounds() { el.rounds.textContent = `${tracker.state.wins[0]} – ${tracker.state.wins[1]}`; }

  // ---------- OBS ----------
  let obs = null, loopId = 0, busy = false, retryT;
  async function connect(quiet) {
    clearTimeout(retryT);
    cfg.url = el.url.value.trim() || 'ws://127.0.0.1:4455'; cfg.pass = el.pass.value; save();
    if (obs) { obs.onclose = null; obs.close(); obs = null; }
    status('Connecting…', 'warn');
    try {
      obs = await AutoScore.connectObs(cfg.url, cfg.pass);
    } catch (e) {
      status('No OBS', 'err'); if (!quiet) bar(e.message, [['OK', null]], 8000);
      if (el.on.checked) retryT = setTimeout(() => connect(true), 5000);
      return;
    }
    obs.onclose = () => { obs = null; status('OBS closed', 'err'); if (el.on.checked) retryT = setTimeout(() => connect(true), 5000); };
    try {
      const { inputs } = await obs.call('GetInputList');
      el.src.innerHTML = '<option value="">Pick your game capture…</option>' + inputs.map(i => `<option></option>`).join('');
      inputs.forEach((inp, k) => { const o = el.src.options[k + 1]; o.value = o.textContent = inp.inputName; });
      if (cfg.source && inputs.some(i => i.inputName === cfg.source)) el.src.value = cfg.source;
      else { // best guess: a game / capture-card source
        const g = inputs.find(i => /game_capture|dshow|av_capture|decklink|window_capture/.test(i.inputKind));
        if (g) { el.src.value = g.inputName; cfg.source = g.inputName; save(); }
      }
    } catch (e) { status('OBS error', 'err'); return; }
    start();
  }
  function start() {
    const id = ++loopId;
    if (!obs) return status('Not connected', '');
    if (!el.on.checked) return status('Connected · paused', 'warn');
    if (!el.src.value) return status('Pick a source', 'warn');
    status('Watching', 'ok');
    (async function loop() {
      while (id === loopId && obs && el.on.checked) {
        const t0 = performance.now();
        try {
          const s = await AutoScore.grab(obs, el.src.value);
          tracker.feed(s);
          el.hp1.textContent = s.hud ? Math.round(s.hp[0] * 100) + '%' : '–';
          el.hp2.textContent = s.hud ? Math.round(s.hp[1] * 100) + '%' : '–';
          status(s.hud ? 'Watching · fight' : 'Watching · no fight on screen', 'ok');
        } catch (e) {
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
    else { loopId++; status(obs ? 'Connected · paused' : 'Off', obs ? 'warn' : ''); }
  });
  el.src.addEventListener('change', () => { cfg.source = el.src.value; save(); tracker.reset(); renderRounds(); start(); });
  for (const i of [el.url, el.pass]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); connect(false); } });

  if (cfg.on) connect(true);
})();
