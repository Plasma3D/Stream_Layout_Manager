// Twitch markers without a real account: settings answers, bad Client ID refused, nothing sent when not
// connected, and the sign-in window opens Twitch with the right redirect and permission.
module.exports = {
  name: 'Twitch markers (offline parts)',
  async run(t) {
    const { P, app } = t;
    const post = (r, b) => P.ev(`fetch('/api/twitch/${r}', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(JSON.stringify(b))} }).then(r => r.json())`);
    const st = await P.ev(`fetch('/api/twitch/status').then(r => r.json())`);
    t.check('starts not connected', st.connected === false, st);
    t.check('refuses a bad Client ID', /not a Twitch Client ID/.test((await post('client', { clientId: 'bad id!' })).error || ''));
    t.check('no marker without a sign-in', (await post('marker', { description: 'x' })).skipped === true);
    t.check('refuses a made-up token', !!(await post('connect', { token: 'nope' })).error);
    const id = 'abcdefghij0123456789abcdefghij';
    await P.ev(`window.__tw = null, window.sf6app.twitchAuth('${id}').then(r => window.__tw = r), 1`);
    const w = await app.find(/id\.twitch\.tv/, 'page', 15000).catch(() => null);
    const u = w ? new URL(w.url) : null;
    t.check('sign-in window opens on id.twitch.tv', !!u, w && w.url);
    if (u) {
      const q = Object.fromEntries(u.searchParams);
      t.check('asks for the markers permission with this Client ID', q.client_id === id && q.scope === 'channel:manage:broadcast' && q.response_type === 'token', q);
      t.check('returns to this app', q.redirect_uri === `http://localhost:${t.PORT}/twitch-auth`, q.redirect_uri);
      await fetch(`http://127.0.0.1:${app.dbg}/json/close/${w.id}`);
      const r = await P.waitFor(`window.__tw`, 5000);
      t.check('closing the window cancels cleanly', r && /closed|cancel/i.test(r.error || ''), r);
    }
  },
};
