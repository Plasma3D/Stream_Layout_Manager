/* Go live + stream health (top bar pill).
   Off air: "Go live" opens a checklist (OBS, where you stream, overlay in OBS, replay buffer, mic),
   each with a fix button, then Start stream.
   On air: the pill shows live time, bitrate and dropped frames from OBS; it turns red and warns
   when frames start dropping. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const A = () => window.SF6Actions;
  const obs = () => A().obs && A().obs();
  const pill = $('#livePill'), txt = $('#livePillTxt'), box = $('#glEd'), rows = $('#glRows');
  let st = { live: false }, prev = null, warnAt = 0, timer = 0;
  const hms = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };

  // ---------- health: poll OBS every 2 s ----------
  async function poll() {
    const o = obs();
    if (!o) { st = { live: false, off: true }; return render(); }
    try {
      const [s, g] = await Promise.all([o.call('GetStreamStatus'), o.call('GetStats').catch(() => ({}))]);
      const now = performance.now();
      if (!s.outputActive) { st = { live: false }; prev = null; return render(); }
      let kbps = st.kbps || 0, dropNow = 0;
      if (prev && now > prev.t) {
        kbps = Math.max(0, (s.outputBytes - prev.bytes) * 8 / (now - prev.t)); // bytes/ms → kbit/s
        const fr = s.outputTotalFrames - prev.total, sk = s.outputSkippedFrames - prev.skipped;
        dropNow = fr > 0 ? sk / fr : 0;
      }
      // recent drops (last ~10 s) decide the colour; the total is shown in the details
      const recent = (st.recent || []).concat(dropNow).slice(-5);
      const recentDrop = recent.reduce((a, b) => a + b, 0) / recent.length;
      const enc = g.outputSkippedFrames && prev && g.outputSkippedFrames > (prev.encSkipped || 0);
      prev = { t: now, bytes: s.outputBytes, total: s.outputTotalFrames, skipped: s.outputSkippedFrames, encSkipped: g.outputSkippedFrames || 0 };
      st = {
        live: true, ms: s.outputDuration || 0, kbps, recent, reconnecting: !!s.outputReconnecting,
        dropTotal: s.outputTotalFrames ? s.outputSkippedFrames / s.outputTotalFrames : 0, recentDrop,
        congestion: s.outputCongestion || 0, encLag: !!enc, cpu: g.cpuUsage,
      };
      st.bad = st.reconnecting ? 'Reconnecting to the server' : recentDrop > 0.01 ? `Dropping frames (network): ${(recentDrop * 100).toFixed(1)} %` : st.encLag ? 'Encoder overloaded: OBS is skipping frames' : '';
      if (st.bad && Date.now() - warnAt > 60000) { warnAt = Date.now(); A().toast('⚠ ' + st.bad, 5000); }
    } catch { st = { live: false }; }
    render();
  }
  function render() {
    pill.classList.toggle('on', !!st.live); pill.classList.toggle('bad', !!st.bad && st.live);
    pill.hidden = !!st.off;
    if (!st.live) { txt.textContent = 'Go live'; pill.title = 'Check everything, then start streaming'; return; }
    const mb = st.kbps >= 1000 ? (st.kbps / 1000).toFixed(1) + ' Mb/s' : Math.round(st.kbps) + ' kb/s';
    txt.textContent = `LIVE ${hms(st.ms)} · ${mb}` + (st.dropTotal >= 0.001 ? ` · ${(st.dropTotal * 100).toFixed(1)} % drop` : '');
    pill.title = (st.bad ? st.bad + '\n' : 'Stream healthy\n') + `Dropped frames in total: ${(st.dropTotal * 100).toFixed(2)} %` + (st.cpu != null ? `\nOBS CPU: ${st.cpu.toFixed(1)} %` : '') + '\nClick to stop the stream';
  }
  function loop() { clearInterval(timer); timer = setInterval(poll, 2000); poll(); }
  loop();

  // ---------- checklist ----------
  // each check → { ok: true | false | null (info), text, fix: [label, fn] }
  async function checks() {
    const o = obs(), out = [];
    if (!o) return [{ ok: false, name: 'OBS', text: 'Not connected', fix: ['Connect', () => { close(); A().showTab('obs'); const c = $('#obsConn'); if (c) c.open = true; }] }];
    out.push({ ok: true, name: 'OBS', text: 'Connected' });
    // where it streams
    try {
      const svc = await o.call('GetStreamServiceSettings');
      const ss = svc.streamServiceSettings || {}, label = ss.service || (ss.server ? ss.server.replace(/^\w+:\/\//, '').split('/')[0] : '');
      const prof = (await o.call('GetProfileList')).currentProfileName;
      const has = !!(ss.key || ss.stream_key || (svc.streamServiceType || '').includes('whip'));
      out.push({ ok: label && has ? true : false, name: 'Streaming to', text: label ? `${label} (OBS profile "${prof}")` + (has ? '' : ': no stream key in OBS') : 'No stream service set in OBS (Settings → Stream)',
        fix: document.querySelector('#svChan:not([hidden])') ? ['Change', () => { close(); A().applyView && !A().getView().chat && A().applyView({ ...A().getView(), chat: true }); $('#svChan').focus(); }] : null });
    } catch { out.push({ ok: null, name: 'Streaming to', text: 'Could not read it from OBS' }); }
    // overlay as a browser source
    try {
      const { inputs } = await o.call('GetInputList', { inputKind: 'browser_source' });
      let n = 0;
      for (const i of inputs || []) {
        const u = ((await o.call('GetInputSettings', { inputName: i.inputName })).inputSettings || {}).url || '';
        if (/overlay\.html|transition\.html/.test(u) && /localhost|127\.0\.0\.1/.test(u)) n++;
      }
      out.push({ ok: n > 0, name: 'Overlay', text: n ? `In OBS (${n} browser source${n > 1 ? 's' : ''})` : 'Not found in OBS', fix: n ? null : ['How', () => { close(); A().showTab('obs'); }] });
    } catch { out.push({ ok: null, name: 'Overlay', text: 'Could not check' }); }
    // replay buffer (instant replay + highlights)
    try {
      const r = await o.call('GetReplayBufferStatus');
      out.push({ ok: r.outputActive ? true : null, name: 'Replay buffer', text: r.outputActive ? 'On' : 'Off: instant replay and highlights need it',
        fix: r.outputActive ? null : ['Turn on', async () => { await o.call('StartReplayBuffer'); await refresh(); }] });
    } catch { out.push({ ok: null, name: 'Replay buffer', text: 'Not set up in OBS (Settings → Output → Replay Buffer)' }); }
    // mics: any muted?
    try {
      const all = (await o.call('GetInputList')).inputs || [];
      const mics = all.filter(i => /input_capture|coreaudio_input|pulse_input|alsa_input/.test(i.inputKind || ''));
      if (!mics.length) out.push({ ok: null, name: 'Mic', text: 'No mic in OBS' });
      for (const m of mics) {
        const muted = (await o.call('GetInputMute', { inputName: m.inputName })).inputMuted;
        out.push({ ok: !muted, name: 'Mic', text: `${m.inputName}: ${muted ? 'muted' : 'on'}`, fix: muted ? ['Unmute', async () => { await o.call('SetInputMute', { inputName: m.inputName, inputMuted: false }); await refresh(); }] : null });
      }
    } catch { out.push({ ok: null, name: 'Mic', text: 'Could not check' }); }
    // what goes out first
    try { const g = await o.call('GetCurrentProgramScene'); out.push({ ok: null, name: 'First scene', text: g.sceneName || g.currentProgramSceneName }); } catch { }
    return out;
  }
  async function refresh() {
    rows.innerHTML = '<p class="hint">Checking…</p>';
    const list = await checks();
    rows.innerHTML = '';
    for (const c of list) {
      const r = document.createElement('div'); r.className = 'gl-row ' + (c.ok === true ? 'ok' : c.ok === false ? 'bad' : 'info');
      const i = document.createElement('i'); i.textContent = c.ok === true ? '✓' : c.ok === false ? '✕' : '•';
      const n = document.createElement('b'); n.textContent = c.name;
      const t = document.createElement('span'); t.textContent = c.text;
      r.append(i, n, t);
      if (c.fix) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost xs'; b.textContent = c.fix[0]; b.addEventListener('click', async () => { b.disabled = true; try { await c.fix[1](); } catch (e) { A().toast('OBS: ' + e.message, 4000); b.disabled = false; } }); r.append(b); }
      rows.append(r);
    }
    const bad = list.filter(c => c.ok === false).length, go = $('#glGo');
    go.disabled = !obs();
    go.textContent = bad ? `▶ Start anyway (${bad} problem${bad > 1 ? 's' : ''})` : '▶ Start stream';
    go.classList.toggle('warn', !!bad);
  }
  function open() { box.hidden = false; refresh(); }
  function close() { box.hidden = true; }
  $('#glGo').addEventListener('click', async () => {
    const o = obs(); if (!o) return;
    const go = $('#glGo'); go.disabled = true;
    try { await o.call('StartStream'); close(); A().toast('Starting the stream…', 2500); setTimeout(poll, 1500); }
    catch (e) { A().toast('OBS: ' + e.message, 5000); }
    finally { go.disabled = false; }
  });
  $('#glX').addEventListener('click', close); $('#glCancel').addEventListener('click', close);
  box.addEventListener('pointerdown', e => { if (e.target === box) close(); });
  document.addEventListener('keydown', e => { if (!box.hidden && e.key === 'Escape') close(); });
  // live: click to stop (asks twice)
  let stopAsk = 0;
  pill.addEventListener('click', async () => {
    if (!st.live) return open();
    if (Date.now() - stopAsk > 4000) { stopAsk = Date.now(); return A().toast('Click LIVE again to stop the stream', 4000); }
    stopAsk = 0;
    try { await obs().call('StopStream'); A().toast('Stream stopped', 3000); setTimeout(poll, 1500); } catch (e) { A().toast('OBS: ' + e.message, 4000); }
  });
  window.SLMGoLive = { open, poll };
})();
