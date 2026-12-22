/* Countdown screens (OBS tab): Starting soon (?scene=soon) and Be right back (?scene=brb).
   Each has a time it ends and an OBS scene to switch to when it reaches zero. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const A = () => window.SF6Actions;
  const obs = () => A().obs && A().obs();
  const hhmm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  // the OBS scene list, for every "switch to" menu
  async function sceneNames() {
    const o = obs(); if (!o) return null;
    try { return ((await o.call('GetSceneList')).scenes || []).map(s => s.sceneName).reverse(); } catch { return null; }
  }

  function card(key, { left: leftWord, done: doneWord, toast }) {
    const at = $(`#${key}At`), sceneSel = $(`#${key}Scene`), left = $(`#${key}Left`);
    const cd = () => (window.Sync && Sync.state && Sync.state[key]) || {};
    const set = patch => Sync.update({ [key]: patch });

    // typed time → the next time it comes (today, or tomorrow if it has passed)
    at.addEventListener('change', () => {
      if (!at.value) return set({ at: 0, done: 0 });
      const [h, m] = at.value.split(':').map(Number), d = new Date();
      d.setHours(h, m, 0, 0);
      if (d.getTime() < Date.now() - 30000) d.setDate(d.getDate() + 1);
      set({ at: d.getTime(), done: 0 });
    });
    document.querySelectorAll(`[data-${key}]`).forEach(b => b.addEventListener('click', () => {
      const cur = Number(cd().at) || 0, base = cur > Date.now() ? cur : Date.now();
      set({ at: Math.round((base + Number(b.dataset[key]) * 60000) / 1000) * 1000, done: 0 });
    }));
    $(`#${key}Clear`).addEventListener('click', () => set({ at: 0, done: 0 }));
    sceneSel.addEventListener('change', () => set({ scene: sceneSel.value }));

    async function loadScenes() {
      const names = await sceneNames(); if (!names) return;
      const want = cd().scene || '';
      sceneSel.innerHTML = '';
      sceneSel.append(new Option("Don't switch", ''));
      for (const n of names) sceneSel.append(new Option(n, n));
      if (want && !names.includes(want)) sceneSel.append(new Option(want + ' (not in OBS)', want));
      sceneSel.value = want;
    }
    sceneSel.addEventListener('focus', loadScenes);

    function render() {
      const s = cd(), t = Number(s.at) || 0;
      if (document.activeElement !== at) at.value = t ? hhmm(t) : '';
      if (document.activeElement !== sceneSel && sceneSel.value !== (s.scene || '')) {
        if (s.scene && ![...sceneSel.options].some(o => o.value === s.scene)) sceneSel.append(new Option(s.scene, s.scene));
        sceneSel.value = s.scene || '';
      }
      const sec = t ? Math.ceil((t - Date.now()) / 1000) : null;
      left.textContent = sec == null ? '' : sec > 0 ? `${leftWord} ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : doneWord;
    }
    // at zero: switch once (only right then: not when the app opens hours later)
    async function tick() {
      render();
      const s = cd(), t = Number(s.at) || 0;
      if (!t || !s.scene || s.done === t || Date.now() < t || Date.now() - t > 60000) return;
      const o = obs(); if (!o) return;
      set({ done: t });
      try { await o.call('SetCurrentProgramScene', { sceneName: s.scene }); A().toast(`${toast}: switched to ${s.scene}`, 3000); }
      catch (e) { A().toast(toast + ': ' + e.message, 5000); }
    }
    setInterval(tick, 500);
    if (window.Sync) Sync.on(() => render());
    return loadScenes;
  }

  const loaders = [
    card('soon', { left: 'starts in', done: 'started', toast: 'Starting' }),
    card('brb', { left: 'back in', done: 'back', toast: 'Back' }),
  ];
  const loadScenes = () => loaders.forEach(f => f());

  // ▶ Show Be right back now: the scene whose overlay is ?scene=brb (Set up OBS names it "Be right back")
  $('#brbGo').addEventListener('click', async () => {
    const o = obs(); if (!o) return A().toast('Connect to OBS first (OBS tab → Connection)', 4000);
    try {
      const names = await sceneNames() || [];
      let scene = names.find(n => n === 'Be right back');
      if (!scene) {
        const { inputs } = await o.call('GetInputList', { inputKind: 'browser_source' });
        for (const i of inputs || []) {
          const url = ((await o.call('GetInputSettings', { inputName: i.inputName })).inputSettings || {}).url || '';
          if (!/overlay\.html\?scene=brb\b/.test(url)) continue;
          for (const n of names) if (((await o.call('GetSceneItemList', { sceneName: n })).sceneItems || []).some(x => x.sourceName === i.inputName)) { scene = n; break; }
          if (scene) break;
        }
      }
      if (!scene) return A().toast('No Be right back scene in OBS yet: OBS tab → Set up OBS for me', 5000);
      await o.call('SetCurrentProgramScene', { sceneName: scene });
      A().toast('On stream: ' + scene, 2500);
    } catch (e) { A().toast('Be right back: ' + e.message, 5000); }
  });

  setTimeout(loadScenes, 3000);
  window.SLMSoon = { loadScenes };
})();
