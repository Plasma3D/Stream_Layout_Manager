// Stream channels: OBS profiles → chats; the picker switches OBS + chat; blocked while live; OBS-side switch.
module.exports = {
  name: 'Stream channels',
  async run(t) {
    const { P, obs } = t;
    await t.connectObs();
    await P.ev(`SF6Actions.applyView({ preview: false, chat: true }), SF6Actions.showTab('settings'), document.querySelector('#chRead').click(), 1`);
    const rows = () => P.ev(`[...document.querySelectorAll('.ch-row')].map(r => r.querySelector('b').textContent + '|' + r.querySelector('.ch-svc').textContent + (r.classList.contains('on') ? '|NOW' : ''))`);
    await P.waitFor(`document.querySelectorAll('.ch-row').length === 3`, 5000);
    const r = await rows();
    t.check('reads the OBS profiles and where the current one streams', r[0] === 'Twitch main|Twitch|NOW' && r.length === 3, r);
    await P.ev(`(() => { const v = ['garuda_tv', 'https://www.youtube.com/@LofiGirl', 'https://kick.com/garuda']; document.querySelectorAll('.ch-row input').forEach((i, n) => { i.value = v[n]; i.dispatchEvent(new Event('change')); }); return 1; })()`);
    await t.wait(500);
    t.check('chat follows the current profile', (await P.ev(`document.querySelector('#svChatIn').value`)) === 'garuda_tv');
    t.check('picker appears in the chat column', await P.ev(`!document.querySelector('#svChan').hidden && document.querySelector('#svChan').options.length === 3`));
    const pick = n => P.ev(`(() => { const s = document.querySelector('#svChan'); s.value = ${JSON.stringify(n)}; s.dispatchEvent(new Event('change')); return 1; })()`);
    await pick('Kick backup'); await t.wait(1200);
    t.check('picking switches the OBS profile', (await obs.state()).profile === 'Kick backup', (await obs.state()).profile);
    t.check('…and the chat', (await P.ev(`document.querySelector('#svChatIn').value`)) === 'https://kick.com/garuda');
    t.check('Kick on a custom server is labelled Kick', (await rows()).includes('Kick backup|Kick|NOW'), await rows());
    await obs.get('/stream-on'); await pick('Twitch main'); await t.wait(1000);
    t.check('no switching while live', (await obs.state()).profile === 'Kick backup', (await obs.state()).profile);
    await obs.get('/stream-off');
    await obs.get('/profile?name=' + encodeURIComponent('Twitch main')); await t.wait(1000);
    t.check('switching in OBS moves the chat', (await P.ev(`document.querySelector('#svChatIn').value`)) === 'garuda_tv');
    const stored = await P.ev(`localStorage.getItem('sf6ov:chans')`);
    t.check('stream keys never reach the app', !/SECRET/.test(stored), stored);
    await P.ev(`SF6Actions.applyView({ preview: false, chat: false }), 1`);
  },
};
