// (--online) Alt+click a real chat message: YouTube (Lofi Girl, always live) and a busy Twitch channel.
const { attach } = require('../lib');
module.exports = {
  name: 'Chat pick on real chats (online)',
  online: true,
  async run(t) {
    const { P, app } = t;
    await P.ev(`SF6Actions.applyView({ preview: false, chat: true }), 1`);
    const pick = async (frameRe, rowSel, bodySel) => {
      const fr = (await app.targets()).find(x => x.type === 'iframe' && frameRe.test(x.url)); if (!fr) return 'no chat frame';
      const F = await attach(fr);
      try {
        await F.ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /^reject$/i.test(b.textContent.trim())); if (b) b.click(); return 1; })()`).catch(() => 0);
        const ok = await F.waitFor(`window.__slmPick && document.querySelectorAll(${JSON.stringify(rowSel)}).length`, 25000);
        if (!ok) return 'no messages';
        await P.ev(`Sync.update({ chatmsg: { text: '' } }), 1`);
        await F.ev(`(() => { const r = [...document.querySelectorAll(${JSON.stringify(rowSel)})].pop(); (r.querySelector(${JSON.stringify(bodySel)}) || r).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, altKey: true })); return 1; })()`);
        return await P.waitFor(`Sync.state.chatmsg.text && Sync.state.chatmsg.platform + ':' + Sync.state.chatmsg.author`, 4000) || 'nothing reached the panel';
      } finally { F.close(); }
    };
    await P.ev(`SF6Actions.setChat('https://www.youtube.com/@LofiGirl'), 1`); await t.wait(8000);
    const yt = await pick(/youtube\.com\/live_chat/, 'yt-live-chat-text-message-renderer', '#message');
    t.check('YouTube: Alt+click sends the message', /^youtube:./.test(yt), yt);
    let tw = 'not tried';
    for (const ch of ['xqc', 'kaicenat', 'ibai', 'caedrel']) {
      await P.ev(`SF6Actions.setChat(${JSON.stringify(ch)}), 1`); await t.wait(7000);
      tw = await pick(/twitch\.tv\/embed/, '.chat-line__message, [data-a-target="chat-line-message"]', '[data-a-target="chat-line-message-body"], .message');
      if (/^twitch:/.test(tw)) break;
    }
    t.check('Twitch: Alt+click sends the message', /^twitch:./.test(tw), tw);
    await P.ev(`SF6Actions.applyView({ preview: false, chat: false }), 1`);
  },
};
