/* Stream channels: each OBS profile (where OBS streams: service + key, kept inside OBS) gets its chat.
   Settings → Stream channels links them once; the Chat tab's picker switches the OBS profile and the chat
   together; switching the profile in OBS itself moves the chat too. The app never reads stream keys. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const KEY = 'sf6ov:chans';
  const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
  let map = load();                // { [OBS profile]: { chat, service } }
  let profiles = [], current = '';
  const save = () => localStorage.setItem(KEY, JSON.stringify(map));
  const obs = () => window.SF6Actions.obs && window.SF6Actions.obs();
  const toast = t => window.SF6Actions.toast && window.SF6Actions.toast(t, 3500);
  const pick = $('#svChan'), list = $('#chList'), msg = $('#chMsg');

  // OBS stream service → a short label (Twitch / YouTube / Kick / …)
  function serviceOf(s) {
    const t = ((s && s.streamServiceSettings && (s.streamServiceSettings.service || s.streamServiceSettings.server)) || '') + ' ' + ((s && s.streamServiceType) || '');
    if (/twitch/i.test(t)) return 'Twitch';
    if (/youtube/i.test(t)) return 'YouTube';
    if (/kick|live-video\.net/i.test(t)) return 'Kick';
    if (/facebook/i.test(t)) return 'Facebook';
    if (/rtmp_custom|whip/i.test(t)) return 'Custom';
    return t.trim() ? 'Other' : '';
  }
  // what to show: the OBS service, or (custom server) the platform of the linked chat
  const label = m => (m.service && !/^(Custom|Other)$/.test(m.service)) || !m.chat ? m.service || '' : /youtu/i.test(m.chat) ? 'YouTube' : /kick\.com/i.test(m.chat) ? 'Kick' : /^[\w]{2,30}$|twitch\.tv/i.test(m.chat) ? 'Twitch' : m.service;
  const hint = svc => svc === 'YouTube' ? 'YouTube channel link (…/@name) or live link' : svc === 'Kick' ? 'Kick link (kick.com/name)' : 'Twitch name, or a YouTube / Kick link';

  // ---------- Settings → Stream channels ----------
  function render() {
    list.innerHTML = '';
    if (!profiles.length) {
      const p = document.createElement('p'); p.className = 'hint';
      p.textContent = obs() ? 'No profiles read yet. Press Read from OBS.' : 'Connect to OBS (OBS tab → Connection), then press Read from OBS.';
      list.append(p);
    }
    for (const name of profiles) {
      const m = map[name] || {};
      const row = document.createElement('div'); row.className = 'ch-row' + (name === current ? ' on' : '');
      const n = document.createElement('b'); n.textContent = name; n.title = 'OBS profile';
      const svc = document.createElement('span'); svc.className = 'ch-svc'; svc.textContent = label(m) || '?';
      svc.title = m.service ? 'Streams to ' + m.service + ' (from the OBS profile)' : 'Switch to this profile once to see where it streams';
      const inp = document.createElement('input'); inp.placeholder = hint(m.service); inp.value = m.chat || ''; inp.spellcheck = false;
      inp.setAttribute('aria-label', 'Chat for ' + name);
      inp.addEventListener('change', () => {
        map[name] = { ...(map[name] || {}), chat: inp.value.trim() }; save(); renderPick();
        if (name === current) follow();
      });
      const cur = document.createElement('span'); cur.className = 'ch-cur'; cur.textContent = name === current ? 'Now' : '';
      row.append(n, svc, inp, cur);
      list.append(row);
    }
    renderPick();
  }
  // Chat tab picker: only profiles that have a chat
  function renderPick() {
    const names = profiles.length ? profiles : Object.keys(map);
    const withChat = names.filter(n => map[n] && map[n].chat);
    pick.innerHTML = '';
    pick.hidden = !withChat.length;
    if (!withChat.length) return;
    if (current && !withChat.includes(current)) pick.append(new Option(current + ' (no chat linked)', current));
    for (const n of withChat) pick.append(new Option((label(map[n]) ? label(map[n]) + ' · ' : '') + n, n));
    pick.value = current && names.includes(current) ? current : '';
    pick.disabled = !obs();
    pick.title = obs() ? 'Where you stream: switches the OBS profile and the chat' : 'Connect to OBS to switch where you stream';
  }

  // read the profile list + where the current one streams
  async function read(quiet) {
    const o = obs();
    if (!o) { if (!quiet) msg.textContent = 'Connect to OBS first (OBS tab → Connection).'; return; }
    try {
      const r = await o.call('GetProfileList');
      profiles = r.profiles || []; current = r.currentProfileName || '';
      await learnService();
      msg.textContent = quiet ? '' : `${profiles.length} OBS profile${profiles.length === 1 ? '' : 's'} read.`;
    } catch (e) { msg.textContent = 'OBS: ' + e.message; }
    render();
  }
  async function learnService() {
    const o = obs(); if (!o || !current) return;
    try {
      const s = serviceOf(await o.call('GetStreamServiceSettings'));
      if (s) { map[current] = { ...(map[current] || {}), service: s }; save(); }
    } catch { }
  }
  // the current profile's chat goes in the Chat column
  function follow() {
    const m = map[current];
    if (m && m.chat && window.SF6Actions.setChat) window.SF6Actions.setChat(m.chat);
  }
  async function live() {
    const o = obs(); if (!o) return '';
    const [s, r] = await Promise.all([o.call('GetStreamStatus').catch(() => ({})), o.call('GetRecordStatus').catch(() => ({}))]);
    return s.outputActive ? 'streaming' : r.outputActive ? 'recording' : '';
  }
  // picked in the Chat tab: switch OBS, then the chat follows (CurrentProfileChanged)
  pick.addEventListener('change', async () => {
    const want = pick.value, o = obs();
    if (!o || !want || want === current) return;
    const busy = await live();
    if (busy) { pick.value = current; return toast(`OBS is ${busy}: stop it first to change where you stream.`); }
    pick.disabled = true;
    try { await o.call('SetCurrentProfile', { profileName: want }); }
    catch (e) { pick.value = current; toast('OBS: ' + e.message); }
    finally { pick.disabled = false; }
  });
  $('#chRead').addEventListener('click', () => read(false));

  // ---------- from the OBS connection (autoscore-ui.js) ----------
  window.SLMChannels = {
    async connected() { await read(true); follow(); },
    closed() { renderPick(); render(); },
    async event(type, d) {
      if (type === 'CurrentProfileChanged') {
        current = d.profileName || ''; await learnService(); render(); follow();
        const m = map[current];
        toast(m && m.chat ? `Streaming to ${label(m) ? label(m) + ' · ' : ''}${current}: chat switched` : `OBS profile: ${current} (no chat linked: Settings → Stream channels)`);
      } else if (type === 'ProfileListChanged') {
        profiles = d.profiles || profiles; render();
      }
    },
  };
  render();
})();
