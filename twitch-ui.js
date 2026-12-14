/* Settings → Twitch markers: Client ID, Twitch sign-in (desktop app), marker per saved highlight. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const A = () => window.SF6Actions;
  const api = (route, body) => fetch('/api/twitch/' + route, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}).then(r => r.json()).catch(() => ({ error: 'The app is not reachable' }));
  const client = $('#twClient'), now = $('#twNow'), btn = $('#twConnect'), disc = $('#twDisc'), on = $('#twOn');
  $('#twRedirect').textContent = `http://localhost:${location.port || 3005}/twitch-auth`;
  let st = {};
  function render(s) {
    if (s && !s.error) st = s;
    if (document.activeElement !== client) client.value = st.clientId || '';
    now.textContent = st.connected ? (st.expired ? 'Sign-in expired' : 'Connected: ' + st.login) : st.clientId ? 'Not connected' : '';
    now.classList.toggle('bad', !!st.expired);
    btn.textContent = st.connected && !st.expired ? 'Reconnect' : 'Connect';
    disc.hidden = !st.connected;
    on.checked = st.on !== false; on.disabled = !st.connected;
    $('#twSetup').open = !st.clientId;
  }
  btn.addEventListener('click', async () => {
    const id = client.value.trim();
    if (!id) return A().toast('Paste your Twitch Client ID first (one-time setup above)', 4000);
    if (!(window.sf6app && window.sf6app.twitchAuth)) return A().toast('Connect Twitch from the desktop app', 4000);
    btn.disabled = true;
    try {
      let r = await api('client', { clientId: id });
      if (r.error) return A().toast(r.error, 5000);
      const a = await window.sf6app.twitchAuth(id);
      if (a.error) return A().toast('Twitch: ' + a.error, 5000);
      r = await api('connect', { token: a.token });
      if (r.error) return A().toast('Twitch: ' + r.error, 6000);
      render(r); A().toast('Twitch connected: ' + r.login, 3000);
    } finally { btn.disabled = false; }
  });
  disc.addEventListener('click', async () => render(await api('disconnect', {})));
  on.addEventListener('change', async () => render(await api('on', { on: on.checked })));
  client.addEventListener('change', async () => { const r = await api('client', { clientId: client.value.trim() }); if (r.error) A().toast(r.error, 5000); else render(r); });
  api('status').then(render);

  // a marker now (from a saved highlight); quiet unless something needs fixing
  let warned = 0;
  window.SLMTwitch = {
    async marker(description) {
      if (!st.connected || st.on === false) return;
      const r = await api('marker', { description });
      if (r.ok) A().toast('Twitch marker added', 1800);
      else if (r.error && !/Not live/.test(r.error) && Date.now() - warned > 60000) { warned = Date.now(); A().toast(r.error, 5000); if (/expired/.test(r.error)) api('status').then(render); }
    },
  };
})();
