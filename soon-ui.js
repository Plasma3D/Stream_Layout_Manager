/* Starting soon (OBS tab): when the stream starts, shown as a countdown on ?scene=soon,
   and the OBS scene to switch to when it reaches zero. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const A = () => window.SF6Actions;
  const obs = () => A().obs && A().obs();
  const at = $('#soonAt'), sceneSel = $('#soonScene'), left = $('#soonLeft');
  const soon = () => (window.Sync && Sync.state && Sync.state.soon) || {};
  const set = patch => Sync.update({ soon: patch });
  const hhmm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  // typed time → the next time it comes (today, or tomorrow if it has passed)
  at.addEventListener('change', () => {
    if (!at.value) return set({ at: 0, done: 0 });
    const [h, m] = at.value.split(':').map(Number), d = new Date();
    d.setHours(h, m, 0, 0);
    if (d.getTime() < Date.now() - 30000) d.setDate(d.getDate() + 1);
    set({ at: d.getTime(), done: 0 });
  });
  document.querySelectorAll('[data-soon]').forEach(b => b.addEventListener('click', () => {
    const cur = Number(soon().at) || 0, base = cur > Date.now() ? cur : Date.now();
    set({ at: Math.round((base + Number(b.dataset.soon) * 60000) / 1000) * 1000, done: 0 });
  }));
  $('#soonClear').addEventListener('click', () => set({ at: 0, done: 0 }));
  sceneSel.addEventListener('change', () => set({ scene: sceneSel.value }));

  // OBS scenes for the "switch to" list
  async function loadScenes() {
    const o = obs(); if (!o) return;
    try {
      const names = ((await o.call('GetSceneList')).scenes || []).map(s => s.sceneName).reverse();
      const want = soon().scene || '';
      sceneSel.innerHTML = '';
      sceneSel.append(new Option("Don't switch", ''));
      for (const n of names) sceneSel.append(new Option(n, n));
      if (want && !names.includes(want)) sceneSel.append(new Option(want + ' (not in OBS)', want));
      sceneSel.value = want;
    } catch { }
  }
  sceneSel.addEventListener('focus', loadScenes);

  function render() {
    const s = soon(), t = Number(s.at) || 0;
    if (document.activeElement !== at) at.value = t ? hhmm(t) : '';
    if (document.activeElement !== sceneSel && sceneSel.value !== (s.scene || '')) {
      if (s.scene && ![...sceneSel.options].some(o => o.value === s.scene)) sceneSel.append(new Option(s.scene, s.scene));
      sceneSel.value = s.scene || '';
    }
    const sec = t ? Math.ceil((t - Date.now()) / 1000) : null;
    left.textContent = sec == null ? '' : sec > 0 ? `starts in ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : 'started';
  }
  // at zero: switch once (only right then: not when the app opens hours later)
  async function tick() {
    render();
    const s = soon(), t = Number(s.at) || 0;
    if (!t || !s.scene || s.done === t || Date.now() < t || Date.now() - t > 60000) return;
    const o = obs(); if (!o) return;
    set({ done: t });
    try { await o.call('SetCurrentProgramScene', { sceneName: s.scene }); A().toast(`Starting: switched to ${s.scene}`, 3000); }
    catch (e) { A().toast('Starting soon: ' + e.message, 5000); }
  }
  setInterval(tick, 500);
  if (window.Sync) Sync.on(() => render());
  setTimeout(loadScenes, 3000);
  window.SLMSoon = { loadScenes };
})();
