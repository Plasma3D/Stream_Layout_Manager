// Chat on stream: a message from the chat column → overlay card for N seconds; Hide now; other pages ignored.
module.exports = {
  name: 'Chat on stream',
  async run(t) {
    const { P } = t;
    await P.ev(`SF6Actions.showTab('event'), (() => { const s = document.querySelector('#cmSecs'); s.value = '8'; s.dispatchEvent(new Event('change')); return 1; })()`);
    const send = (src, text) => P.ev(`window.dispatchEvent(new MessageEvent('message', { data: { slmChat: { platform: 'twitch', author: 'viewer_42', text: ${JSON.stringify(text)}, color: 'rgb(255, 105, 180)' } }, source: ${src} })), 1`);
    await send('window', 'from somewhere else'); await t.wait(300);
    t.check('ignores messages not from the chat column', (await P.ev(`Sync.state.chatmsg.text`)) !== 'from somewhere else');
    await t.overlay(''); await t.wait(2000);
    await send(`document.querySelector('#svChatFrame').contentWindow`, 'KALAS IS COOKING'); await t.wait(800);
    const m = JSON.parse(await P.ev(`JSON.stringify(Sync.state.chatmsg)`));
    t.check('message goes on stream for 8 s', m.text === 'KALAS IS COOKING' && Math.round((m.until - m.id) / 1000) === 8, m);
    const card = await t.inOverlay(`d.querySelector('.cm').hidden ? 'hidden' : d.querySelector('.cm-a').textContent + ': ' + d.querySelector('.cm-m').textContent`);
    t.check('overlay shows the card', card === 'viewer_42: KALAS IS COOKING', card);
    await P.shot('chat-card.png');
    await P.ev(`document.querySelector('#cmHide').click(), 1`); await t.wait(1000);
    t.check('Hide now hides it', (await t.inOverlay(`d.querySelector('.cm').hidden`)) === true);
    await send(`document.querySelector('#svChatFrame').contentWindow`, 'short one');
    await P.ev(`Sync.update({ chatmsg: { until: Date.now() + 1500 } }), 1`); await t.wait(1000);
    t.check('still up before the time is up', (await t.inOverlay(`d.querySelector('.cm').hidden`)) === false);
    t.check('hides by itself when the time is up', await P.waitFor(`document.querySelector('#tf').contentDocument.querySelector('.cm').hidden`, 6000));
  },
};
